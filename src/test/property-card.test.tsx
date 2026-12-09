import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import PropertyCard from "@/components/PropertyCard";

function renderCard(sold?: boolean) {
  render(
    <MemoryRouter>
      <PropertyCard
        id="00000000-0000-0000-0000-000000000001"
        title="Land in Gothatar"
        price={5_000_000}
        type="land"
        imageUrl="https://example.com/photo.webp"
        propertyPublicId={1027}
        sold={sold}
      />
    </MemoryRouter>
  );
  return screen.getByRole("link");
}

describe("PropertyCard", () => {
  it("shows a Sold ribbon that screen readers announce with the listing", () => {
    const link = renderCard(true);
    expect(screen.getByText("Sold")).toBeInTheDocument();
    expect(link).toHaveAccessibleName(/^Sold\b.*Land in Gothatar/);
    expect(link).toHaveAttribute("href", "/properties/land-in-gothatar-1027");
  });

  it("has no ribbon on a listing for sale", () => {
    renderCard();
    expect(screen.queryByText("Sold")).not.toBeInTheDocument();
  });
});
