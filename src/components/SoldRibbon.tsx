import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

interface SoldRibbonProps {
  /** "card" for listing cards, "gallery" for the larger photo on the listing page. */
  size?: "card" | "gallery";
  className?: string;
}

/**
 * A diagonal "Sold" band across the top-right corner of a listing photo. Place it
 * inside a `relative` container; it clips itself, so the container does not need
 * overflow-hidden. The band is centred on a point inside the corner box and
 * rotated about that point, so its ends always run off the box edges whatever
 * the font renders at.
 */
const SoldRibbon = ({ size = "card", className }: SoldRibbonProps) => {
  const { t } = useTranslation("common");
  const isGallery = size === "gallery";

  return (
    <div
      className={cn(
        "pointer-events-none absolute right-0 top-0 z-10 overflow-hidden",
        isGallery ? "h-32 w-32 sm:h-36 sm:w-36 lg:h-44 lg:w-44" : "h-28 w-28",
        className
      )}
    >
      <span
        className={cn(
          "absolute flex -translate-x-1/2 -translate-y-1/2 rotate-45 items-center justify-center gap-1",
          "border-y border-white/40 bg-red-700 font-heading font-bold uppercase text-white",
          "shadow-[0_3px_10px_rgba(0,0,0,0.35)]",
          // Letter spacing breaks the joined headline stroke of Devanagari, so Nepali gets none.
          "[&:lang(ne)]:tracking-normal",
          isGallery
            ? "left-[88px] top-10 w-[184px] py-1.5 text-xs tracking-[0.3em] sm:left-[98px] sm:top-[46px] sm:w-[208px] sm:py-2 sm:text-sm lg:left-[120px] lg:top-14 lg:w-[250px] lg:py-2.5 lg:text-base"
            : "left-[74px] top-[38px] w-[160px] py-1 text-xs tracking-[0.25em]"
        )}
      >
        <Check className={isGallery ? "h-3.5 w-3.5 sm:h-4 sm:w-4 lg:h-5 lg:w-5" : "h-3 w-3"} strokeWidth={3} aria-hidden="true" />
        {/* Letter spacing also pads the last letter; this evens the text out. */}
        <span className={cn(isGallery ? "-mr-[0.3em]" : "-mr-[0.25em]", "[&:lang(ne)]:mr-0")}>
          {t("property.statuses.sold")}
        </span>
      </span>
    </div>
  );
};

export default SoldRibbon;
