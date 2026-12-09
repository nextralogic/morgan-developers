import { beforeEach, describe, expect, it, vi } from "vitest";

// Records every query-builder call per table instead of talking to Supabase.
const { calls } = vi.hoisted(() => {
  const calls: Record<string, [string, unknown[]][]> = {};
  return { calls };
});

vi.mock("@/integrations/supabase/client", () => {
  const builder = (table: string) => {
    const log = (calls[table] ??= []);
    const result =
      table === "locations" ? { data: [{ id: "loc-1" }], error: null } : { data: [], error: null, count: 0 };
    const b: unknown = new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === "then") return (resolve: (value: unknown) => void) => resolve(result);
          return (...args: unknown[]) => {
            log.push([String(prop), args]);
            return b;
          };
        },
      }
    );
    return b;
  };
  return { supabase: { from: (table: string) => builder(table) } };
});

import { searchProperties } from "@/services/propertySearchService";

const orderColumns = () => calls.properties.filter(([method]) => method === "order").map(([, args]) => args[0]);

describe("property search", () => {
  beforeEach(() => {
    for (const table of Object.keys(calls)) delete calls[table];
  });

  it("returns listings for sale and sold ones in the initial, unfiltered list", async () => {
    await searchProperties({});
    expect(calls.properties).toContainEqual(["in", ["status", ["published", "sold"]]]);
    expect(calls.properties).toContainEqual(["eq", ["is_deleted", false]]);
    expect(orderColumns()).toEqual(["status", "created_at", "property_public_id"]);
  });

  it("still includes sold listings when filters, search and a sort are applied", async () => {
    await searchProperties({
      type: "land",
      minPrice: 1_000_000,
      maxPrice: 90_000_000,
      district: "Kathmandu",
      query: "gothatar",
      sort: "price_low",
      page: 2,
    });
    expect(calls.properties).toContainEqual(["in", ["status", ["published", "sold"]]]);
    expect(calls.properties).toContainEqual(["eq", ["type", "land"]]);
    expect(calls.properties).toContainEqual(["gte", ["price", 1_000_000]]);
    expect(calls.properties).toContainEqual(["in", ["location_id", ["loc-1"]]]);
    // Listings for sale first, then the chosen sort within each group.
    expect(orderColumns()).toEqual(["status", "price", "property_public_id"]);
    expect(calls.properties).toContainEqual(["range", [12, 23]]);
  });
});
