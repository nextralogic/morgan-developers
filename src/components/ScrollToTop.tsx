import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Opens every new page at the top. Without it a single-page app keeps the old
 * scroll position, so a listing clicked halfway down the list would open its
 * page halfway down too.
 *
 * - Only a change of path counts. Filters, pages of results and #anchors change
 *   the query or the hash, and keep their own scrolling.
 * - Back and forward (POP) are left to the browser, so returning to the list
 *   keeps your place in it.
 * - The first page load is left alone too, for the same reason on a reload.
 */
const ScrollToTop = () => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const lastPathname = useRef(pathname);

  // Before paint, so the new page never shows at the old position first.
  useLayoutEffect(() => {
    if (pathname === lastPathname.current) return;
    lastPathname.current = pathname;
    if (navigationType !== "POP") window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, navigationType]);

  return null;
};

export default ScrollToTop;
