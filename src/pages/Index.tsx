import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import HeroSearchForm from "@/components/HeroSearchForm";
import PropertyCard from "@/components/PropertyCard";
import { ArrowDown, ArrowRight, BadgeCheck, Sparkles, TrendingUp } from "lucide-react";
import { getMostViewedProperties } from "@/services/analyticsService";
import { usePageMeta } from "@/lib/seo/usePageMeta";
import { SITE_URL } from "@/lib/seo/constants";
import { buildHomeMeta, HERO_IMAGE } from "@/lib/seo/core";
import { HOME_SECTION_SIZE, isSoldStatus, type PublicListingStatus } from "@/lib/public-listings";
import { useTranslation } from "react-i18next";

const HOME_LISTING_SELECT = "*, locations(name), property_images(image_url, is_primary)";

const SOLD_SECTION_ID = "sold-properties";

/**
 * The newest listings with one status, and how many have it in all. Featured
 * shows those for sale; Sold Properties, right below it, shows those sold.
 */
async function fetchHomeListings(status: PublicListingStatus) {
  const { data, error, count } = await supabase
    .from("properties")
    .select(HOME_LISTING_SELECT, { count: "exact" })
    .eq("status", status)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false })
    .order("property_public_id", { ascending: false })
    .limit(HOME_SECTION_SIZE);
  if (error) throw error;
  return { listings: data, total: count ?? data.length };
}

type HomeListing = Awaited<ReturnType<typeof fetchHomeListings>>["listings"][number];

function ListingGrid({ listings, loading, skeletons }: { listings?: HomeListing[]; loading: boolean; skeletons: number }) {
  return (
    <div className="mt-8 grid grid-cols-1 gap-5 sm:mt-10 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
      {loading
        ? Array.from({ length: skeletons }).map((_, i) => (
            <div key={i} className="space-y-3">
              <Skeleton className="aspect-[4/3] w-full rounded-xl" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))
        : listings?.map((p) => {
            const image = p.property_images.find((img) => img.is_primary) ?? p.property_images[0];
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
                imageUrl={image?.image_url}
                locationName={p.locations?.name}
                propertyPublicId={p.property_public_id}
                sold={isSoldStatus(p.status)}
              />
            );
          })}
    </div>
  );
}

const Index = () => {
  const { t, i18n } = useTranslation(["home", "common"]);
  const numberLocale = i18n.resolvedLanguage?.startsWith("ne") ? "ne-NP" : "en-US";

  usePageMeta(buildHomeMeta(SITE_URL));

  const { data: featured, isLoading } = useQuery({
    queryKey: ["featured-properties"],
    queryFn: () => fetchHomeListings("published"),
  });

  const { data: sold, isLoading: soldLoading } = useQuery({
    queryKey: ["sold-properties"],
    queryFn: () => fetchHomeListings("sold"),
  });
  const hasSold = (sold?.total ?? 0) > 0;
  const featuredEmpty = !isLoading && featured?.listings.length === 0;

  const { data: mostViewed } = useQuery({
    queryKey: ["most-viewed-properties"],
    queryFn: () => getMostViewedProperties(6),
  });

  return (
    <>
      <Navbar />
      <main>
        {/* Hero */}
        <section className="relative flex min-h-[75vh] items-center sm:min-h-[85vh]">
          <img
            src={HERO_IMAGE.src}
            srcSet={HERO_IMAGE.srcSet}
            sizes={HERO_IMAGE.sizes}
            width={HERO_IMAGE.width}
            height={HERO_IMAGE.height}
            alt={t("hero.imageAlt", { ns: "home" })}
            className="absolute inset-0 h-full w-full object-cover"
            fetchpriority="high"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-foreground/70 via-foreground/50 to-foreground/80" />

          <div className="container relative z-10 py-16 sm:py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-widest text-primary-foreground/60 sm:text-sm">
                {t("hero.eyebrow", { ns: "home" })}
              </p>
              <h1 className="mt-3 font-heading text-3xl font-bold leading-[1.1] text-primary-foreground sm:text-4xl md:text-5xl lg:text-6xl">
                {t("hero.titleLine1", { ns: "home" })}
                <br />
                {t("hero.titleLine2", { ns: "home" })}
              </h1>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-primary-foreground/75 sm:mt-5 sm:text-base md:text-lg">
                {t("hero.subtitle", { ns: "home" })}
              </p>
            </div>

            <div className="mt-8 max-w-4xl sm:mt-12">
              <HeroSearchForm />
            </div>
          </div>
        </section>

        {/* Featured Listings */}
        <section className="section-padding bg-background">
          <div className="container">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-primary [&:lang(ne)]:tracking-normal">
                  {t("featured.eyebrow", { ns: "home" })}
                </p>
                <h2 className="mt-1 font-heading">{t("featured.title", { ns: "home" })}</h2>
                <p className="mt-2 max-w-md text-sm text-muted-foreground sm:text-base">
                  {t("featured.description", { ns: "home" })}
                </p>
              </div>
              <Button asChild variant="ghost" className="hidden gap-1.5 sm:inline-flex">
                <Link to="/properties">
                  {t("buttons.viewAllProperties", { ns: "common" })} <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>

            {featuredEmpty ? (
              <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center sm:mt-10 sm:py-16">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
                  <Sparkles className="h-6 w-6" />
                </span>
                <h3 className="mt-4 font-heading text-lg font-semibold sm:text-xl">{t("featured.emptyTitle", { ns: "home" })}</h3>
                <p className="mt-2 max-w-md text-sm text-muted-foreground sm:text-base">
                  {hasSold ? t("featured.emptyWithSold", { ns: "home" }) : t("featured.empty", { ns: "home" })}
                </p>
                {hasSold && (
                  <Button asChild variant="outline" className="mt-6 gap-2">
                    <a href={`#${SOLD_SECTION_ID}`}>
                      {t("featured.emptyCta", { ns: "home" })} <ArrowDown className="h-4 w-4" />
                    </a>
                  </Button>
                )}
              </div>
            ) : (
              <ListingGrid listings={featured?.listings} loading={isLoading} skeletons={HOME_SECTION_SIZE} />
            )}

            <div className="mt-8 text-center sm:hidden">
              <Button asChild variant="outline" className="gap-2">
                <Link to="/properties">
                  {t("buttons.viewAllProperties", { ns: "common" })} <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {/* Sold Properties: the track record, right below the listings for sale. */}
        {(soldLoading || hasSold) && (
          <section
            id={SOLD_SECTION_ID}
            aria-labelledby={`${SOLD_SECTION_ID}-title`}
            className="section-padding scroll-mt-16 border-t border-border/60 bg-secondary/60"
          >
            <div className="container">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-primary [&:lang(ne)]:tracking-normal">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t("sold.eyebrow", { ns: "home" })}
                  </p>
                  <h2 id={`${SOLD_SECTION_ID}-title`} className="mt-1 font-heading">
                    {t("sold.title", { ns: "home" })}
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground sm:text-base">
                    {t("sold.description", { ns: "home" })}
                  </p>
                </div>
                {sold && hasSold && (
                  <div className="flex shrink-0 items-center gap-3 self-start rounded-xl border border-border bg-card px-4 py-3 shadow-sm sm:self-auto">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-700/10 text-red-700" aria-hidden="true">
                      <BadgeCheck className="h-5 w-5" />
                    </span>
                    <p className="flex flex-col">
                      <span className="font-heading text-2xl font-bold leading-none text-foreground">
                        {new Intl.NumberFormat(numberLocale).format(sold.total)}
                      </span>
                      <span className="mt-1 text-xs font-medium text-muted-foreground">
                        {t("sold.countLabel", { ns: "home", count: sold.total })}
                      </span>
                    </p>
                  </div>
                )}
              </div>

              <ListingGrid listings={sold?.listings} loading={soldLoading} skeletons={3} />

              {sold && sold.total > sold.listings.length && (
                <div className="mt-8 text-center sm:mt-10">
                  <Button asChild variant="outline" className="gap-2">
                    <Link to="/properties">
                      {t("buttons.viewAllProperties", { ns: "common" })} <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Most Viewed */}
        {mostViewed && mostViewed.length > 0 && mostViewed.some(p => p.view_count > 0) && (
          <section className="section-padding border-t border-border/60 bg-background">
            <div className="container">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-primary [&:lang(ne)]:tracking-normal">
                    <TrendingUp className="h-3.5 w-3.5" /> {t("popular.eyebrow", { ns: "home" })}
                  </p>
                  <h2 className="mt-1 font-heading">{t("popular.title", { ns: "home" })}</h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground sm:text-base">
                    {t("popular.description", { ns: "home" })}
                  </p>
                </div>
              </div>

              <div className="mt-8 grid gap-5 grid-cols-1 sm:mt-10 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {mostViewed.filter(p => p.view_count > 0).map((p) => {
                  const primaryImg = p.property_images?.find((img) => img.is_primary);
                  const firstImg = p.property_images?.[0];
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
                      imageUrl={primaryImg?.image_url || firstImg?.image_url}
                      locationName={p.locations?.name}
                      propertyPublicId={p.property_public_id}
                    />
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
};

export default Index;
