-- Firti Path MVP Step 3:
-- 1. Strict per-truck verification (that exact truck must be approved AND have its own
--    approved registration & fitness, plus owner's approved NID & license).
-- 2. Immutable uploaded files for owners (no UPDATE/DELETE by owners; admin only).
-- 3. Storage bucket upload limits (5 MB max, allowed MIME types only).
-- 4. Update public_vehicles and is_approved_vehicle_photo to use per-truck verification.

-- ============================================================================
-- 1. Strict Per-Truck Verification Helpers
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_vehicle_approved_for_owner(p_vehicle_id uuid, p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    JOIN public.vehicles v ON v.owner_id = u.id
    WHERE u.id = p_owner_id
      AND u.role = 'owner'
      AND u.is_blocked = false
      AND v.id = p_vehicle_id
      AND v.verification_status = 'approved'
      AND EXISTS (
        SELECT 1 FROM public.documents dn
        WHERE dn.owner_id = p_owner_id
          AND dn.doc_type = 'nid'
          AND dn.status = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.documents dl
        WHERE dl.owner_id = p_owner_id
          AND dl.doc_type = 'license'
          AND dl.status = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.documents dr
        WHERE dr.owner_id = p_owner_id
          AND dr.vehicle_id = v.id
          AND dr.doc_type = 'registration'
          AND dr.status = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.documents df
        WHERE df.owner_id = p_owner_id
          AND df.vehicle_id = v.id
          AND df.doc_type = 'fitness'
          AND df.status = 'approved'
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_owner_verified(p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.owner_id = p_owner_id
      AND public.is_vehicle_approved_for_owner(v.id, p_owner_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_vehicle_photo(p_photo_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.photo_path = p_photo_path
      AND public.is_vehicle_approved_for_owner(v.id, v.owner_id)
  );
$$;

-- Safe public view: only trucks that pass full per-truck verification
CREATE OR REPLACE VIEW public.public_vehicles AS
SELECT
  v.id,
  v.truck_type,
  v.body_type,
  v.capacity_tons,
  v.photo_path,
  v.verification_status
FROM public.vehicles v
WHERE public.is_vehicle_approved_for_owner(v.id, v.owner_id);

-- ============================================================================
-- 2. Storage Bucket Limits (5 MB max, strict MIME allowlist)
-- ============================================================================

UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'vehicles';

UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
WHERE id = 'documents';

-- ============================================================================
-- 3. Immutable Storage Policies for Owners (INSERT-only; UPDATE/DELETE admin only)
-- ============================================================================

DROP POLICY IF EXISTS storage_documents_insert ON storage.objects;
DROP POLICY IF EXISTS storage_documents_update ON storage.objects;
DROP POLICY IF EXISTS storage_documents_delete ON storage.objects;

DROP POLICY IF EXISTS storage_vehicles_insert_owner ON storage.objects;
DROP POLICY IF EXISTS storage_vehicles_update_owner_or_admin ON storage.objects;
DROP POLICY IF EXISTS storage_vehicles_delete_owner_or_admin ON storage.objects;

CREATE POLICY storage_documents_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.get_user_role(auth.uid()) = 'owner'
    AND NOT public.is_user_blocked(auth.uid())
  );

CREATE POLICY storage_documents_update_admin_only ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'documents' AND public.is_admin())
  WITH CHECK (bucket_id = 'documents' AND public.is_admin());

CREATE POLICY storage_documents_delete_admin_only ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND public.is_admin());

CREATE POLICY storage_vehicles_insert_owner ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'vehicles'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.get_user_role(auth.uid()) = 'owner'
    AND NOT public.is_user_blocked(auth.uid())
  );

CREATE POLICY storage_vehicles_update_admin_only ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'vehicles' AND public.is_admin())
  WITH CHECK (bucket_id = 'vehicles' AND public.is_admin());

CREATE POLICY storage_vehicles_delete_admin_only ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'vehicles' AND public.is_admin());

-- Also ensure vehicles & documents rows prevent reusing an already-submitted storage path
CREATE UNIQUE INDEX IF NOT EXISTS vehicles_photo_path_unique
  ON public.vehicles (photo_path)
  WHERE photo_path IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS documents_storage_path_unique
  ON public.documents (storage_path);
