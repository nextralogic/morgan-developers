import { useMemo, useEffect, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { logPropertyView } from "@/services/analyticsService";
import { getRelatedProperties } from "@/services/propertySearchService";
import { supabase } from "@/integrations/supabase/client";
import { parsePropertyPublicId, isUUID, buildPropertyUrl } from "@/lib/property-url";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import LeadForm from "@/components/LeadForm";
import ImageGallery from "@/components/ImageGallery";
import PropertyCard from "@/components/PropertyCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { MapPin, Ruler, ArrowLeft, ArrowRight, BadgeCheck, Home, Layers } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import ShareButtons from "@/components/ShareButtons";
import ListingLandSize from "@/components/ListingLandSize";
import { formatAreaWithUnit, listingAreaSqft, priceQuoteUnit, pricePerUnit } from "@/lib/area-utils";
import { propertyDataKey, takeInitialData } from "@/lib/initial-data";
import { usePageMeta } from "@/lib/seo/usePageMeta";
import { SITE_URL } from "@/lib/seo/constants";
import { buildNoIndexMeta, buildPropertyMeta } from "@/lib/seo/core";
import { isPublicListingStatus, isSoldStatus } from "@/lib/public-listings";
import { useTranslation } from "react-i18next";

const PROPERTY_DETAIL_SELECT =
  "*, locations(id, display_name, province, district, municipality_or_city, ward, area_name), property_images(*)";

/** A listing visitors may see: for sale or sold, and not archived. */
async function fetchPublicProperty(slug: string) {
  const propertyPublicId = parsePropertyPublicId(slug);
  const query = supabase.from("properties").select(PROPERTY_DETAIL_SELECT);
  // Old links use the UUID, whose last group can be all digits, so it is checked first.
  const filtered = isUUID(slug)
    ? query.eq("id", slug)
    : propertyPublicId
      ? query.eq("property_public_id", propertyPublicId)
      : null;
  if (!filtered) throw new Error("Invalid property URL");

  const { data, error } = await filtered.single();
  if (error) throw error;
  // Owners and staff can read their drafts and archived listings, but the public page never shows them.
  if (data && (data.is_deleted === true || !isPublicListingStatus(data.status))) {
    return null;
  }
  return data;
}

type PropertyDetailRow = NonNullable<Awaited<ReturnType<typeof fetchPublicProperty>>>;

const PropertyDetail = () => {
  const { t, i18n } = useTranslation(["propertyDetail", "common", "tools"]);
  const numberLocale = i18n.resolvedLanguage?.startsWith("ne") ? "ne-NP" : "en-US";
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const { data: property, isLoading } = useQuery({
    queryKey: ["property", slug],
    queryFn: () => fetchPublicProperty(slug!),
    // The edge function embeds the row on the first page load, so the photo and
    // details render without waiting for this fetch. It still runs to refresh it.
    initialData: () => (slug ? takeInitialData<PropertyDetailRow>(propertyDataKey(slug)) : undefined),
    enabled: !!slug,
    retry: false,
  });

  // Send old UUID links and outdated title slugs to the canonical URL.
  useEffect(() => {
    if (!property || !slug) return;
    const canonical = buildPropertyUrl(property.title, property.property_public_id);
    if (`/properties/${slug}` !== canonical) navigate(canonical, { replace: true });
  }, [property, slug, navigate]);

  const { data: amenities } = useQuery({
    queryKey: ["property-amenities", property?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("property_amenities")
        .select("amenity_id, amenities(name, icon)")
        .eq("property_id", property!.id);
      if (error) throw error;
      return data;
    },
    enabled: !!property?.id,
  });

  const relatedDistrict = property?.locations?.district ?? null;
  const { data: related } = useQuery({
    queryKey: ["related-properties", property?.id],
    queryFn: () => getRelatedProperties(property!.id, relatedDistrict, property!.type),
    enabled: !!property?.id,
    staleTime: 10 * 60 * 1000,
  });

  const locationPath = useMemo(() => {
    const loc = property?.locations;
    if (!loc) return [];
    const parts: { id: string; name: string }[] = [];
    if (loc.area_name) parts.push({ id: "area", name: loc.area_name });
    if (loc.ward) parts.push({ id: "ward", name: t("location.ward", { ns: "propertyDetail", ward: loc.ward }) });
    if (loc.municipality_or_city) parts.push({ id: "mun", name: loc.municipality_or_city });
    if (loc.district) parts.push({ id: "dist", name: loc.district });
    if (loc.province) parts.push({ id: "prov", name: loc.province });
    return parts;
  }, [property, t]);

  // --- SEO: must be called unconditionally (before early returns) ---
  const images = property?.property_images ?? [];
  const location = property?.locations ?? null;
  const orderedImageUrls = [...images]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((img) => img.image_url);

  const pageMeta = property
    ? buildPropertyMeta(SITE_URL, {
        title: property.title,
        description: property.description,
        price: Number(property.price),
        type: property.type,
        status: property.status,
        areaSqft: property.area_sqft ? Number(property.area_sqft) : null,
        areaValue: property.area_value ? Number(property.area_value) : null,
        areaUnit: property.area_unit,
        propertyPublicId: property.property_public_id,
        createdAt: property.created_at,
        updatedAt: property.updated_at,
        imageUrls: orderedImageUrls,
        location,
      })
    : isLoading
      ? null
      : buildNoIndexMeta(t("errors.propertyNotFound", { ns: "propertyDetail" }));

  usePageMeta(pageMeta);

  // --- Track property view (best-effort, once per mount). Only listings for sale count:
  // log_property_view ignores sold ones, so they never top the "most viewed" list. ---
  const viewLogged = useRef(false);
  useEffect(() => {
    if (property && property.status === "published" && !viewLogged.current) {
      viewLogged.current = true;
      logPropertyView(property.id);
    }
  }, [property]);

  if (isLoading) {
    return (
      <>
        <Navbar />
        <main className="container page-padding min-h-screen">
          <Skeleton className="aspect-video w-full rounded-xl" />
          <Skeleton className="mt-6 h-8 w-2/3" />
          <Skeleton className="mt-3 h-4 w-1/3" />
        </main>
        <Footer />
      </>
    );
  }

  if (!property) {
    return (
      <>
        <Navbar />
        <main className="container flex min-h-[60vh] flex-col items-center justify-center text-center">
          <Home className="h-12 w-12 text-muted-foreground/30" />
          <h1 className="mt-4 font-heading text-2xl font-bold">{t("errors.propertyNotFound", { ns: "propertyDetail" })}</h1>
          <p className="mt-2 max-w-sm text-muted-foreground">{t("errors.propertyUnavailable", { ns: "propertyDetail" })}</p>
          <Button asChild variant="outline" className="mt-6 gap-2">
            <Link to="/properties"><ArrowLeft className="h-4 w-4" /> {t("actions.backToListings", { ns: "propertyDetail" })}</Link>
          </Button>
        </main>
        <Footer />
      </>
    );
  }

  const typeLabels: Record<string, string> = {
    apartment: t("property.types.apartment", { ns: "common" }),
    house: t("property.types.house", { ns: "common" }),
    land: t("property.types.land", { ns: "common" }),
  };

  // Visitors see "Available" or "Sold"; "Published" is the dashboard's word.
  const sold = isSoldStatus(property.status);
  const statusLabel = sold
    ? t("property.publicStatuses.sold", { ns: "common" })
    : t("property.publicStatuses.published", { ns: "common" });

  const { area_value: areaValue, area_unit: areaUnit } = property;
  const areaSqft = listingAreaSqft(
    property.area_sqft ? Number(property.area_sqft) : null,
    areaValue ? Number(areaValue) : null,
    areaUnit
  );
  const quoteUnit = priceQuoteUnit(areaUnit);
  const unitPrice =
    property.type === "land" && areaSqft && Number(property.price) > 0
      ? pricePerUnit(Number(property.price), areaSqft, quoteUnit)
      : null;

  return (
    <>
      <Navbar />
      <main className="container page-padding">
        <Breadcrumb className="mb-6" aria-label={t("breadcrumb.ariaLabel", { ns: "propertyDetail" })}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/">{t("nav.home", { ns: "common" })}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/properties">{t("nav.properties", { ns: "common" })}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate">{property.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-12">
          <div className="min-w-0 space-y-8 sm:space-y-10">
            <ImageGallery images={images} title={property.title} sold={sold} />

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="capitalize">{typeLabels[property.type] ?? property.type}</Badge>
                {sold ? (
                  <Badge className="gap-1 border-transparent bg-red-700 uppercase tracking-wider text-white hover:bg-red-700 [&:lang(ne)]:tracking-normal">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {statusLabel}
                  </Badge>
                ) : (
                  <Badge>{statusLabel}</Badge>
                )}
                <Badge variant="outline" className="text-xs text-muted-foreground">
                  {t("labels.id", { ns: "propertyDetail" })}: {property.property_public_id}
                </Badge>
              </div>
              <h1 className="mt-3 font-heading text-2xl font-bold md:text-3xl">{property.title}</h1>

              {locationPath && locationPath.length > 0 && (
                <p className="mt-2 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4 flex-shrink-0 text-primary" />
                  {locationPath.map((loc, i) => (
                    <span key={loc.id}>
                      {loc.name}
                      {i < locationPath.length - 1 && <span className="mx-0.5 text-border">›</span>}
                    </span>
                  ))}
                </p>
              )}

              <p
                className={`mt-4 font-heading text-2xl font-bold sm:text-3xl ${sold ? "text-muted-foreground" : "text-primary"}`}
              >
                {t("currency.npr", { ns: "common", amount: Number(property.price).toLocaleString(numberLocale) })}
              </p>
              {unitPrice !== null && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("price.perUnit", {
                    ns: "propertyDetail",
                    price: t("currency.npr", { ns: "common", amount: Math.round(unitPrice).toLocaleString(numberLocale) }),
                    unit: t(`landConverter.units.${quoteUnit}.name` as const, { ns: "tools", count: 1 }),
                  })}
                </p>
              )}

              {/* On small screens the enquiry card is far below, so say it is sold up here too. */}
              {sold && (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-700/20 bg-red-700/5 p-4 dark:border-red-400/25 dark:bg-red-500/10 lg:hidden">
                  <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-semibold">{t("soldCard.title", { ns: "propertyDetail" })}</p>
                    <Link
                      to="/properties"
                      className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-red-800 underline-offset-4 hover:underline dark:text-red-300"
                    >
                      {t("soldCard.browse", { ns: "propertyDetail" })} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}

              <div className="mt-4">
                <ShareButtons title={property.title} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {(property.area_sqft || property.area_value) && (
                <div className="rounded-xl border bg-card p-4 text-center sm:p-5">
                  <Ruler className="mx-auto h-5 w-5 text-primary" />
                  <p className="mt-2 text-xs font-semibold sm:text-sm">
                    {formatAreaWithUnit(
                      property.area_value,
                      property.area_unit,
                      property.area_sqft ? Number(property.area_sqft) : null,
                      {
                        t,
                        locale: numberLocale,
                      }
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">{t("labels.area", { ns: "propertyDetail" })}</p>
                </div>
              )}
              <div className="rounded-xl border bg-card p-4 text-center sm:p-5">
                <Layers className="mx-auto h-5 w-5 text-primary" />
                <p className="mt-2 text-xs font-semibold capitalize sm:text-sm">{typeLabels[property.type] ?? property.type}</p>
                <p className="text-xs text-muted-foreground">{t("labels.type", { ns: "propertyDetail" })}</p>
              </div>
              <div className="rounded-xl border bg-card p-4 text-center sm:p-5">
                <div className={`mx-auto h-2.5 w-2.5 rounded-full ${sold ? "bg-red-600" : "bg-green-500"}`} />
                <p className="mt-2 text-xs font-semibold capitalize sm:text-sm">{statusLabel}</p>
                <p className="text-xs text-muted-foreground">{t("labels.status", { ns: "propertyDetail" })}</p>
              </div>
            </div>

            {property.description && (
              <div>
                <h2 className="font-heading text-xl font-semibold">{t("labels.description", { ns: "propertyDetail" })}</h2>
                <p className="mt-3 leading-relaxed text-muted-foreground whitespace-pre-line">
                  {property.description}
                </p>
              </div>
            )}

            {areaSqft && property.type !== "apartment" && <ListingLandSize sqft={areaSqft} unit={areaUnit} />}

            {amenities && amenities.length > 0 && (
              <div>
                <h2 className="font-heading text-xl font-semibold">{t("labels.amenities", { ns: "propertyDetail" })}</h2>
                <div className="mt-4 flex flex-wrap gap-2">
                  {amenities.map((pa) => (
                    <Badge key={pa.amenity_id} variant="outline" className="gap-1.5 rounded-full px-3.5 py-1.5 text-sm">
                      {pa.amenities?.icon && <span>{pa.amenities.icon}</span>}
                      {pa.amenities?.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {location && (
              <div>
                <h2 className="font-heading text-xl font-semibold">{t("labels.location", { ns: "propertyDetail" })}</h2>
                <div className="mt-4 aspect-[2/1] overflow-hidden rounded-xl border bg-muted flex items-center justify-center text-sm text-muted-foreground">
                  <div className="text-center px-4">
                    <MapPin className="mx-auto h-8 w-8 text-primary/40" />
                    <p className="mt-2 font-medium">{location.display_name || location.municipality_or_city || t("location.fallback", { ns: "propertyDetail" })}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground/60">{t("location.mapSoon", { ns: "propertyDetail" })}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div>
            {/* A sold listing still takes enquiries, for similar property; the lead keeps the listing for context. */}
            <Card className="sticky top-20 overflow-hidden rounded-xl shadow-lg">
              {sold && <div className="h-1.5 bg-red-700" aria-hidden="true" />}
              <CardHeader className="pb-4">
                {sold && (
                  <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-red-700/10 text-red-700 dark:bg-red-500/15 dark:text-red-400">
                    <BadgeCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
                <CardTitle className="font-heading text-lg">
                  {sold ? t("soldCard.title", { ns: "propertyDetail" }) : t("leadCard.title", { ns: "propertyDetail" })}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {sold
                    ? t("soldCard.description", { ns: "propertyDetail" })
                    : t("leadCard.description", { ns: "propertyDetail" })}
                </p>
              </CardHeader>
              <CardContent>
                <LeadForm propertyId={property.id} />
                {sold && (
                  <Button asChild variant="outline" className="mt-4 w-full gap-2">
                    <Link to="/properties">
                      {t("soldCard.browse", { ns: "propertyDetail" })} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {related && related.length > 0 && (
          <section className="mt-16 border-t pt-10" aria-labelledby="related-heading">
            <h2 id="related-heading" className="font-heading text-xl font-semibold sm:text-2xl">
              {relatedDistrict && related.every((p) => p.locations?.district === relatedDistrict)
                ? t("related.titleInArea", { ns: "propertyDetail", area: relatedDistrict })
                : t("related.title", { ns: "propertyDetail" })}
            </h2>
            <div className="mt-6 grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p) => {
                const primaryImg = p.property_images?.find((img) => img.is_primary);
                return (
                  <PropertyCard
                    key={p.id}
                    id={p.id}
                    title={p.title}
                    price={Number(p.price)}
                    type={p.type}
                    areaSqft={p.area_sqft ? Number(p.area_sqft) : undefined}
                    areaValue={p.area_value ? Number(p.area_value) : undefined}
                    areaUnit={p.area_unit || undefined}
                    imageUrl={primaryImg?.image_url || p.property_images?.[0]?.image_url}
                    locationName={p.locations?.display_name ?? undefined}
                    propertyPublicId={p.property_public_id}
                  />
                );
              })}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
};

export default PropertyDetail;
