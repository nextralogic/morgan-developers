import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { leadEmailHtml, parseLead, type LeadInput } from "./lead.ts";

/**
 * The only way an enquiry reaches the leads table: checks the form's Cloudflare
 * Turnstile token, saves the lead with the service key, then emails the admin.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Until the TURNSTILE_SECRET_KEY secret is set the check is skipped, so the
 * form keeps working while the Turnstile keys are being set up.
 */
async function passesTurnstile(token: unknown): Promise<boolean> {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!secret) {
    console.warn("TURNSTILE_SECRET_KEY is not set, so this enquiry was accepted without a CAPTCHA check.");
    return true;
  }
  if (typeof token !== "string" || !token) return false;
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: token }),
  });
  const result = await res.json();
  return result.success === true;
}

type Supabase = ReturnType<typeof createClient>;
type PropertyRef = { title: string; property_public_id: number } | null;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Caps on how fast enquiries arrive, so a script can't fill the database or the
 * admin's inbox. Real traffic is a few a day. A count that fails lets the
 * enquiry through, so a database hiccup never loses a real one.
 */
const LEAD_LIMITS = { perEmailPerDay: 3, perHour: 20, perDay: 100 };

async function tooManyLeads(supabase: Supabase, email: string): Promise<boolean> {
  const count = async (windowMs: number, sameEmail = false) => {
    let query = supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .gte("created_at", new Date(Date.now() - windowMs).toISOString());
    if (sameEmail) query = query.ilike("email", email.replace(/[\\%_]/g, "\\$&"));
    const { count, error } = await query;
    if (error) console.error("Lead limit check failed:", error);
    return count ?? 0;
  };
  const [lastHour, lastDay, sameEmail] = await Promise.all([count(HOUR_MS), count(DAY_MS), count(DAY_MS, true)]);
  return lastHour >= LEAD_LIMITS.perHour || lastDay >= LEAD_LIMITS.perDay || sameEmail >= LEAD_LIMITS.perEmailPerDay;
}

/**
 * Emails the admin through Resend when the RESEND_API_KEY, FROM_EMAIL and
 * ADMIN_EMAIL secrets are set; otherwise the lead is only logged. The lead is
 * already saved, so a failed email is logged rather than reported to the visitor.
 */
async function notifyAdmin(supabase: Supabase, leadId: string, lead: LeadInput, property: PropertyRef) {
  const propertyInfo = property ? `${property.title} (#${property.property_public_id})` : "General Inquiry";
  const summary = {
    subject: `New Lead: ${propertyInfo}`,
    property: propertyInfo,
    name: lead.name ?? "",
    email: lead.email ?? "",
    phone: lead.phone || "N/A",
    budget: lead.budget_range || "N/A",
    preferred_time: lead.preferred_contact_time || "N/A",
    message: lead.message || "",
  };

  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) {
    console.log("Lead notification:", JSON.stringify(summary));
    return;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("FROM_EMAIL"),
      to: [Deno.env.get("ADMIN_EMAIL")],
      reply_to: summary.email,
      subject: summary.subject,
      html: leadEmailHtml(summary),
    }),
  });
  if (!res.ok) {
    console.error("Lead email failed:", res.status, await res.text());
    return;
  }
  await supabase.from("leads").update({ notified_at: new Date().toISOString() }).eq("id", leadId);
  console.log("Lead email sent:", leadId);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const lead = parseLead(body);
    if (!lead) return json({ error: "Invalid enquiry" }, 400);
    if (!(await passesTurnstile(body.turnstile_token))) return json({ error: "Verification failed" }, 403);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (await tooManyLeads(supabase, lead.email!)) {
      return json({ error: "Too many enquiries. Please try again later." }, 429);
    }

    const { data: saved, error: insertErr } = await supabase
      .from("leads")
      .insert({ ...lead, source: "website" })
      .select("id, properties(title, property_public_id)")
      .single();
    if (insertErr || !saved) {
      console.error("Lead insert error:", insertErr);
      return json({ error: "Could not save the enquiry" }, 500);
    }

    await notifyAdmin(supabase, saved.id, lead, saved.properties as PropertyRef);

    // Anyone can call this function, so the lead's details are not echoed back.
    return json({ ok: true }, 200);
  } catch (error) {
    console.error("Submit lead error:", error);
    return json({ error: "Internal error" }, 500);
  }
});
