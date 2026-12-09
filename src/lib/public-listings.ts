/**
 * What visitors see of the listings: which statuses are public and the order
 * they are shown in. Shared by the React app and the Netlify edge functions so
 * the listing page and its crawlable HTML always agree. No imports, so it also
 * runs in Deno.
 *
 * Sold listings stay on the site as a record of past sales. They are always
 * shown after the listings that are still for sale.
 */

/** Statuses anyone can see. Row level security allows the same two. */
export const PUBLIC_LISTING_STATUSES = ["published", "sold"] as const;

export type PublicListingStatus = (typeof PUBLIC_LISTING_STATUSES)[number];

export type ListingSort = "newest" | "price_low" | "price_high" | "area_large";

/** Columns the listing page can be ordered by. */
export type ListingOrderColumn = "status" | "created_at" | "price" | "area_sqft" | "property_public_id";

export interface ListingOrder {
  column: ListingOrderColumn;
  ascending: boolean;
  nullsFirst?: boolean;
}

export function isPublicListingStatus(status: string | null | undefined): status is PublicListingStatus {
  return (PUBLIC_LISTING_STATUSES as readonly string[]).includes(status ?? "");
}

export function isSoldStatus(status: string | null | undefined): boolean {
  return status === "sold";
}

/**
 * The full ORDER BY for the public listing page:
 * 1. Status ascending. Postgres sorts an enum by the order its values were
 *    declared (draft, published, sold), so listings for sale come before sold ones.
 * 2. The sort the visitor picked, applied within each group.
 * 3. The public id, newest first, so rows that tie (such as listings created in
 *    the same import) keep the same order and pages never repeat or skip a row.
 */
export function listingOrder(sort?: string | null): ListingOrder[] {
  let chosen: ListingOrder;
  switch (sort) {
    case "price_low":
      chosen = { column: "price", ascending: true };
      break;
    case "price_high":
      chosen = { column: "price", ascending: false };
      break;
    case "area_large":
      chosen = { column: "area_sqft", ascending: false, nullsFirst: false };
      break;
    default:
      chosen = { column: "created_at", ascending: false };
  }
  return [
    { column: "status", ascending: true },
    chosen,
    { column: "property_public_id", ascending: false },
  ];
}

/** listingOrder() as a PostgREST `order` value, for the edge functions' REST calls. */
export function listingOrderParam(sort?: string | null): string {
  return listingOrder(sort)
    .map(({ column, ascending, nullsFirst }) => {
      const nulls = nullsFirst === undefined ? "" : nullsFirst ? ".nullsfirst" : ".nullslast";
      return `${column}.${ascending ? "asc" : "desc"}${nulls}`;
    })
    .join(",");
}

/** PostgREST filter for listings visitors can see. */
export const PUBLIC_LISTING_FILTER = `status=in.(${PUBLIC_LISTING_STATUSES.join(",")})&is_deleted=eq.false`;

/**
 * How many listings each home page section shows: Featured (for sale) and,
 * below it, Sold Properties. Each is newest first, with the public id breaking ties.
 */
export const HOME_SECTION_SIZE = 6;
