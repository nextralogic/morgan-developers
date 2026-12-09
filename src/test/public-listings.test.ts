import { describe, expect, it } from "vitest";
import {
  isPublicListingStatus,
  isSoldStatus,
  listingOrder,
  listingOrderParam,
  PUBLIC_LISTING_FILTER,
} from "@/lib/public-listings";

describe("public listings", () => {
  it("shows listings for sale and sold ones, never drafts", () => {
    expect(isPublicListingStatus("published")).toBe(true);
    expect(isPublicListingStatus("sold")).toBe(true);
    expect(isPublicListingStatus("draft")).toBe(false);
    expect(isPublicListingStatus(undefined)).toBe(false);
    expect(isSoldStatus("sold")).toBe(true);
    expect(isSoldStatus("published")).toBe(false);
    expect(PUBLIC_LISTING_FILTER).toBe("status=in.(published,sold)&is_deleted=eq.false");
  });

  it("puts listings for sale before sold ones whatever the chosen sort", () => {
    for (const sort of ["newest", "price_low", "price_high", "area_large", undefined, "nonsense"]) {
      const order = listingOrder(sort);
      expect(order[0]).toEqual({ column: "status", ascending: true });
      // A unique last key keeps pages stable when the chosen column ties.
      expect(order[order.length - 1]).toEqual({ column: "property_public_id", ascending: false });
    }
  });

  it("applies the chosen sort within each group", () => {
    expect(listingOrder("price_low")[1]).toEqual({ column: "price", ascending: true });
    expect(listingOrder("price_high")[1]).toEqual({ column: "price", ascending: false });
    expect(listingOrder("area_large")[1]).toEqual({ column: "area_sqft", ascending: false, nullsFirst: false });
    // Hand-edited URLs fall back to the newest first.
    expect(listingOrder("nonsense")[1]).toEqual({ column: "created_at", ascending: false });
  });

  it("gives the edge functions the same order as a PostgREST parameter", () => {
    expect(listingOrderParam()).toBe("status.asc,created_at.desc,property_public_id.desc");
    expect(listingOrderParam("area_large")).toBe("status.asc,area_sqft.desc.nullslast,property_public_id.desc");
  });
});
