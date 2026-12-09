import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { MapPin, Maximize } from "lucide-react";
import { formatAreaWithUnit } from "@/lib/area-utils";
import { buildPropertyUrl } from "@/lib/property-url";
import { getThumbnailUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";
import SoldRibbon from "@/components/SoldRibbon";
import { useTranslation } from "react-i18next";

interface PropertyCardProps {
  id: string;
  title: string;
  price: number;
  type: string;
  imageUrl?: string;
  locationName?: string;
  areaSqft?: number;
  areaValue?: number;
  areaUnit?: string;
  propertyPublicId?: number;
  /** Load eagerly for cards visible on first paint. */
  priority?: boolean;
  /** Sold listings get a Sold ribbon and a muted photo and price, so listings for sale stand out. */
  sold?: boolean;
}

const PropertyCard = ({
  id,
  title,
  price,
  type,
  imageUrl,
  locationName,
  areaSqft,
  areaValue,
  areaUnit,
  propertyPublicId,
  priority = false,
  sold = false,
}: PropertyCardProps) => {
  const { t, i18n } = useTranslation("common");
  const numberLocale = i18n.resolvedLanguage?.startsWith("ne") ? "ne-NP" : "en-US";
  const typeLabels: Record<string, string> = {
    apartment: t("property.types.apartment"),
    house: t("property.types.house"),
    land: t("property.types.land"),
  };

  return (
    <Link to={propertyPublicId ? buildPropertyUrl(title, propertyPublicId) : `/properties/${id}`} className="group block">
      <Card className="overflow-hidden border-transparent bg-card shadow-sm transition-all duration-300 hover:border-border hover:shadow-lg">
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          {sold && <SoldRibbon />}
          {imageUrl ? (
            <img
              src={getThumbnailUrl(imageUrl)}
              data-fallback-src={imageUrl}
              alt={title}
              className={cn(
                "h-full w-full object-cover transition duration-500 group-hover:scale-105",
                // Muted until hovered: still a showcase, but it reads as no longer for sale.
                sold && "grayscale-[45%] group-hover:grayscale-0"
              )}
              loading={priority ? "eager" : "lazy"}
              fetchpriority={priority ? "high" : "auto"}
              width={400}
              height={300}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              onError={(e) => {
                const fallback = e.currentTarget.dataset.fallbackSrc;
                if (!fallback) return;
                e.currentTarget.onerror = null;
                e.currentTarget.src = fallback;
              }}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              {t("property.noImage")}
            </div>
          )}
        </div>
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="capitalize text-xs font-medium">
              {typeLabels[type] ?? type}
            </Badge>
            {(areaSqft || areaValue) && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Maximize className="h-3 w-3" />
                {formatAreaWithUnit(areaValue ?? null, areaUnit ?? null, areaSqft ?? null, {
                  t,
                  locale: numberLocale,
                })}
              </span>
            )}
          </div>
          <h3 className="mt-2 font-heading text-sm font-semibold leading-snug line-clamp-2 sm:mt-2.5 sm:text-base">{title}</h3>
          {locationName && (
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground sm:mt-1.5 sm:text-sm">
              <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="truncate">{locationName}</span>
            </p>
          )}
          <p
            className={cn(
              "mt-2 font-heading text-base font-bold sm:mt-3 sm:text-lg",
              sold ? "text-muted-foreground" : "text-primary"
            )}
          >
            {t("currency.npr", { amount: price.toLocaleString(numberLocale) })}
          </p>
        </CardContent>
      </Card>
    </Link>
  );
};

export default PropertyCard;
