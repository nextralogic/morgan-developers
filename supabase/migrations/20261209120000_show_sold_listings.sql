-- Sold listings stay on the public site as a record of past sales, shown with a
-- Sold badge after the listings that are still for sale (2026-12-09).
--
-- Visitors could read only published listings. They can now read sold ones too,
-- but still not drafts or archived (is_deleted) listings. The photo rows follow
-- through the existing "Photos are visible with their listing" policy, and
-- amenities were already public.
--
-- Unchanged on purpose:
-- * log_property_view still counts views of published listings only, so sold
--   listings never climb the "most viewed" list.
-- * listing_photo_locked already locks the photos of every listing that is not
--   an active draft, so sold listings' photos can't be swapped by their owner.
-- * The app orders by status ascending to put published before sold. That
--   relies on the enum's declared order (draft, published, sold); a new status
--   added later must be placed with ADD VALUE ... BEFORE/AFTER accordingly.

-- Safe to run more than once (for example pasted into the SQL Editor, then pushed).
DROP POLICY IF EXISTS "Public can view published properties" ON public.properties;
DROP POLICY IF EXISTS "Public can view published and sold properties" ON public.properties;

CREATE POLICY "Public can view published and sold properties"
ON public.properties
FOR SELECT
USING (
  status IN ('published'::public.property_status, 'sold'::public.property_status)
  AND is_deleted = false
);
