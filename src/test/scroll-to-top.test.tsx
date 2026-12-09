import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { MemoryRouter, useNavigate, type NavigateFunction } from "react-router-dom";
import ScrollToTop from "@/components/ScrollToTop";

const scrollTo = vi.fn();
window.scrollTo = scrollTo as unknown as typeof window.scrollTo;

let navigate: NavigateFunction;
const GrabNavigate = () => {
  navigate = useNavigate();
  return null;
};

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ScrollToTop />
      <GrabNavigate />
    </MemoryRouter>
  );
}

const go = (to: string | number) => act(() => void navigate(to as string));
const TOP = { top: 0, left: 0, behavior: "instant" };

describe("ScrollToTop", () => {
  beforeEach(() => scrollTo.mockClear());

  it("leaves the first page load alone", () => {
    renderAt("/properties");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("opens a listing's page at the top", () => {
    renderAt("/properties");
    go("/properties/house-in-gothatar-1038");
    expect(scrollTo).toHaveBeenCalledWith(TOP);
  });

  it("also opens a page reached by a redirect or replace at the top", () => {
    renderAt("/properties/1038");
    act(() => void navigate("/properties/house-in-gothatar-1038", { replace: true }));
    expect(scrollTo).toHaveBeenCalledWith(TOP);
  });

  it("keeps the scroll position for filters, pages of results and #anchors", () => {
    renderAt("/properties");
    go("/properties?page=2");
    go("/properties?type=land&page=1");
    go("/#sold-properties");
    expect(scrollTo).toHaveBeenCalledTimes(1); // only for / itself, a new path
    scrollTo.mockClear();
    go("/#featured");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("leaves back and forward to the browser, so the list keeps its place", () => {
    renderAt("/properties");
    go("/properties/house-in-gothatar-1038");
    scrollTo.mockClear();

    go(-1);
    expect(scrollTo).not.toHaveBeenCalled();

    // A filter change after coming back is not a new page either.
    act(() => void navigate("/properties?type=land", { replace: true }));
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
