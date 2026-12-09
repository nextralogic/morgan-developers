import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";

// Each home page query is answered with the rows for the status it filters on,
// and every builder call is recorded so the query itself can be checked.
const db = vi.hoisted(() => ({
  rows: {} as Record<string, unknown[]>,
  totals: {} as Record<string, number>,
  calls: [] as [string, unknown[]][],
}));

vi.mock("@/integrations/supabase/client", () => {
  const builder = () => {
    let status = "";
    const b: unknown = new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === "then") {
            return (resolve: (value: unknown) => void) => {
              const data = db.rows[status] ?? [];
              resolve({ data, error: null, count: db.totals[status] ?? data.length });
            };
          }
          return (...args: unknown[]) => {
            db.calls.push([String(prop), args]);
            if (prop === "eq" && args[0] === "status") status = String(args[1]);
            return b;
          };
        },
      }
    );
    return b;
  };
  return { supabase: { from: () => builder() } };
});

vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/HeroSearchForm", () => ({ default: () => null }));
vi.mock("@/lib/seo/usePageMeta", () => ({ usePageMeta: () => {} }));
vi.mock("@/services/analyticsService", () => ({ getMostViewedProperties: async () => [] }));

import Index from "@/pages/Index";

function row(publicId: number, status: "published" | "sold") {
  return {
    id: `00000000-0000-0000-0000-00000000${publicId}`,
    title: `House ${publicId}`,
    price: 18_000_000,
    type: "house",
    status,
    area_sqft: null,
    area_value: 4,
    area_unit: "aana",
    property_public_id: publicId,
    locations: { name: "Gothatar" },
    property_images: [{ image_url: `https://example.com/${publicId}.webp`, is_primary: true }],
  };
}

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Index />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const soldSection = async () => (await screen.findByRole("heading", { name: "Sold Properties" })).closest("section")!;

describe("home page", () => {
  beforeEach(() => {
    db.rows = {};
    db.totals = {};
    db.calls = [];
  });

  it("shows sold listings in their own section right below Featured, each with a Sold ribbon", async () => {
    db.rows = { published: [row(1050, "published")], sold: [row(1043, "sold"), row(1042, "sold")] };
    renderHome();

    const section = await soldSection();
    const soldLinks = await within(section).findAllByRole("link");
    expect(soldLinks).toHaveLength(2);
    for (const link of soldLinks) expect(link).toHaveAccessibleName(/^Sold\b/);
    expect(soldLinks[0]).toHaveAttribute("href", "/properties/house-1043-1043");

    // The total sits beside the heading. Every sold listing is shown, so there is no "view all".
    expect(within(section).getByText("2")).toBeInTheDocument();
    expect(within(section).getByText("properties sold")).toBeInTheDocument();
    expect(within(section).queryByRole("link", { name: /view all/i })).not.toBeInTheDocument();

    const featured = screen.getByRole("heading", { name: "Featured Properties" });
    expect(featured.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByRole("link", { name: /House 1050/ })).not.toHaveAccessibleName(/^Sold\b/);
  });

  it("asks for the newest sold listings, at most six, with the total", async () => {
    db.rows = { sold: [row(1043, "sold")] };
    renderHome();
    await soldSection();

    expect(db.calls).toContainEqual(["eq", ["status", "sold"]]);
    expect(db.calls).toContainEqual(["eq", ["is_deleted", false]]);
    expect(db.calls).toContainEqual(["limit", [6]]);
    expect(db.calls).toContainEqual(["select", [expect.any(String), { count: "exact" }]]);
    const orders = db.calls.filter(([method]) => method === "order").map(([, args]) => args);
    expect(orders).toContainEqual(["created_at", { ascending: false }]);
    expect(orders).toContainEqual(["property_public_id", { ascending: false }]);
  });

  it("links to every property when more have been sold than the section shows", async () => {
    db.rows = { sold: [1043, 1042, 1041, 1040, 1039, 1038].map((id) => row(id, "sold")) };
    db.totals = { sold: 20 };
    renderHome();

    const section = await soldSection();
    expect(await within(section).findByText("20")).toBeInTheDocument();
    expect(within(section).getByRole("link", { name: /view all properties/i })).toHaveAttribute("href", "/properties");
  });

  it("when nothing is for sale, Featured says new listings are coming and points to the sold ones", async () => {
    db.rows = { published: [], sold: [row(1043, "sold")] };
    renderHome();

    expect(await screen.findByText("New properties coming soon")).toBeInTheDocument();
    const cta = await screen.findByRole("link", { name: /see what we've sold/i });
    expect(cta).toHaveAttribute("href", "#sold-properties");
    expect(await soldSection()).toHaveAttribute("id", "sold-properties");
  });

  it("leaves the sold section out when nothing has been sold", async () => {
    db.rows = { published: [row(1050, "published")], sold: [] };
    renderHome();

    await screen.findByRole("link", { name: /House 1050/ });
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Sold Properties" })).not.toBeInTheDocument());
    expect(screen.queryByText("New properties coming soon")).not.toBeInTheDocument();
  });
});
