import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";

// 20 listings, 12 a page: page 1 has 12, page 2 has 8.
const { searchProperties } = vi.hoisted(() => ({
  searchProperties: vi.fn(async (filters: { page?: number }) => {
    const page = filters.page ?? 1;
    const ids = page === 1 ? Array.from({ length: 12 }, (_, i) => 1043 - i) : Array.from({ length: 8 }, (_, i) => 1031 - i);
    return {
      data: ids.map((id) => ({
        id: `00000000-0000-0000-0000-00000000${id}`,
        title: `House ${id}`,
        price: 18_000_000,
        type: "house",
        status: "sold",
        area_sqft: null,
        area_value: 4,
        area_unit: "aana",
        property_public_id: id,
        locations: { display_name: "Gothatar, Kathmandu" },
        property_images: [],
      })),
      totalCount: 20,
      page,
      pageSize: 12,
    };
  }),
}));

// The real client starts an auth session on import, which needs localStorage.
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/services/propertySearchService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/propertySearchService")>()),
  searchProperties,
}));
vi.mock("@/components/Navbar", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/FilterSidebar", () => ({ default: () => null }));
vi.mock("@/lib/seo/usePageMeta", () => ({ usePageMeta: () => {} }));

import Properties from "@/pages/Properties";

const scrollIntoView = vi.fn();
Element.prototype.scrollIntoView = scrollIntoView;

function renderListing() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/properties"]}>
        <Properties />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const topPagination = () => screen.findByRole("navigation", { name: "Pagination, top of list" });
const bottomPagination = () => screen.findByRole("navigation", { name: "Pagination" });

describe("listing page pagination", () => {
  beforeEach(() => {
    searchProperties.mockClear();
    scrollIntoView.mockClear();
  });

  it("shows the pages above the list as well as below it, with crawlable links", async () => {
    renderListing();
    for (const nav of [await topPagination(), await bottomPagination()]) {
      expect(within(nav).getByRole("link", { name: "2" })).toHaveAttribute("href", "/properties?page=2");
    }
    // The top one sits with the result count, before the first listing.
    const top = await topPagination();
    const firstCard = screen.getByRole("link", { name: /House 1043/ });
    expect(top.compareDocumentPosition(firstCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(top.parentElement).toHaveTextContent("20 properties found");
  });

  it("scrolls back to the first row after a page change from the bottom, and moves focus there", async () => {
    renderListing();
    // Scrolled down to the bottom pagination: the results header is above the viewport.
    const header = (await topPagination()).parentElement!;
    vi.spyOn(header, "getBoundingClientRect").mockReturnValue({ top: -1400 } as DOMRect);

    fireEvent.click(within(await bottomPagination()).getByRole("link", { name: "2" }));

    await waitFor(() => expect(searchProperties).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Property listings" }));
    expect(await screen.findByRole("link", { name: /House 1031/ })).toBeInTheDocument();
  });

  it("doesn't move the page when the top pagination is used, as the first row is already in view", async () => {
    renderListing();
    const top = await topPagination();
    vi.spyOn(top.parentElement!, "getBoundingClientRect").mockReturnValue({ top: 320 } as DOMRect);

    fireEvent.click(within(top).getByRole("link", { name: "2" }));

    await waitFor(() => expect(searchProperties).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Property listings" }));
  });
});
