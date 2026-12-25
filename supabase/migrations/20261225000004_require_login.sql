-- Firti Path: Require login for all application data and storage access.
-- Revokes ALL anon/PUBLIC access from public views, RPCs, tables, and storage policies.

-- 1. Revoke anon/PUBLIC access from views
REVOKE ALL ON public.public_posts FROM PUBLIC, anon;
GRANT SELECT ON public.public_posts TO authenticated;

REVOKE ALL ON public.public_vehicles FROM PUBLIC, anon;
GRANT SELECT ON public.public_vehicles TO authenticated;

REVOKE ALL ON public.public_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.public_profiles TO authenticated;

REVOKE ALL ON public.post_offers FROM PUBLIC, anon;
GRANT SELECT ON public.post_offers TO authenticated;

-- 2. Revoke anon/PUBLIC access from RPCs
REVOKE ALL ON FUNCTION public.get_post_matches(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_post_matches(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_booking_contacts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_booking_contacts(uuid) TO authenticated;

-- 3. Re-revoke anon/PUBLIC access from all 9 base tables
REVOKE ALL ON public.users FROM PUBLIC, anon;
REVOKE ALL ON public.vehicles FROM PUBLIC, anon;
REVOKE ALL ON public.documents FROM PUBLIC, anon;
REVOKE ALL ON public.posts FROM PUBLIC, anon;
REVOKE ALL ON public.offers FROM PUBLIC, anon;
REVOKE ALL ON public.bookings FROM PUBLIC, anon;
REVOKE ALL ON public.booking_events FROM PUBLIC, anon;
REVOKE ALL ON public.ratings FROM PUBLIC, anon;
REVOKE ALL ON public.notifications FROM PUBLIC, anon;

-- 4. Remove anon access from vehicle photo storage policy (authenticated only)
DROP POLICY IF EXISTS storage_vehicles_select_approved_or_owner ON storage.objects;

CREATE POLICY storage_vehicles_select_approved_or_owner ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'vehicles'
    AND (
      public.is_approved_vehicle_photo(name)
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );
