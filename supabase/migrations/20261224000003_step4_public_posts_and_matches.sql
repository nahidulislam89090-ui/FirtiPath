-- Firti Path MVP Step 4:
-- 1. Restrict direct SELECT on public.posts to author and admin only (no anon/other user reads).
-- 2. Re-enforce anon cannot read public_profiles, post_offers, users, vehicles, documents, etc.
-- 3. Reject phone numbers in public posts.note (Bangla and English digits, spaces/dashes/etc.).
-- 4. Safe public_posts view (omits author_id, plate_number, names, phones, addresses).
-- 5. get_post_matches(p_post_id) RPC for automatic opposite-type matching.

-- ============================================================================
-- 1. Phone Number Detection Helper (Bangla + English digits)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.contains_phone_number(p_text text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_text IS NULL OR btrim(p_text) = '' THEN false
    ELSE
      regexp_replace(
        translate(p_text, '০১২৩৪৫৬৭৮৯', '0123456789'),
        '[\s\-\(\)\.\+]+',
        '',
        'g'
      ) ~ '(88)?0?1[3-9][0-9]{8}'
  END;
$$;

-- ============================================================================
-- 2. Update posts_enforce_rules to Reject Phone Numbers in note
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_post_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_role text;
BEGIN
  v_author_role := public.get_user_role(NEW.author_id);

  IF NEW.note IS NOT NULL AND public.contains_phone_number(NEW.note) THEN
    RAISE EXCEPTION 'Phone numbers are not allowed in post note';
  END IF;

  IF NOT public.is_admin_or_service() THEN
    IF public.is_user_blocked(NEW.author_id) THEN
      RAISE EXCEPTION 'Blocked users cannot create or edit posts';
    END IF;

    IF TG_OP = 'INSERT' THEN
      IF NEW.status IS DISTINCT FROM 'open' THEN
        RAISE EXCEPTION 'New posts must have status open';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF OLD.status <> 'open' THEN
        RAISE EXCEPTION 'Only open posts can be edited';
      END IF;
      IF NEW.status = 'booked' THEN
        RAISE EXCEPTION 'Users cannot set post status to booked';
      END IF;
      IF NEW.author_id IS DISTINCT FROM OLD.author_id
         OR NEW.post_type IS DISTINCT FROM OLD.post_type THEN
        RAISE EXCEPTION 'Cannot change post author or type';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR NEW.trip_date IS DISTINCT FROM OLD.trip_date THEN
    IF NEW.trip_date < public.today_dhaka() OR NEW.trip_date > public.today_dhaka() + 30 THEN
      RAISE EXCEPTION 'trip_date must be between today and 30 days ahead (Asia/Dhaka)';
    END IF;
  END IF;

  IF NEW.post_type = 'truck' THEN
    IF v_author_role IS DISTINCT FROM 'owner' THEN
      RAISE EXCEPTION 'Only owners can create truck posts';
    END IF;
    IF NOT public.is_admin_or_service() AND NOT public.is_owner_verified(NEW.author_id) THEN
      RAISE EXCEPTION 'Unverified owners cannot publish truck posts';
    END IF;
    IF NOT public.is_vehicle_approved_for_owner(NEW.vehicle_id, NEW.author_id) THEN
      RAISE EXCEPTION 'Truck post must use author''s own approved vehicle';
    END IF;
  ELSIF NEW.post_type = 'load' THEN
    IF v_author_role IS DISTINCT FROM 'customer' THEN
      RAISE EXCEPTION 'Only customers can create load posts';
    END IF;
    NEW.is_return_trip := false;
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. Restrict Direct Reads on public.posts to Author & Admin Only
-- ============================================================================

DROP POLICY IF EXISTS posts_select_public_open ON public.posts;
DROP POLICY IF EXISTS posts_select_author_or_admin ON public.posts;

CREATE POLICY posts_select_author_or_admin ON public.posts
  FOR SELECT TO authenticated
  USING (author_id = auth.uid() OR public.is_admin());

REVOKE SELECT ON public.posts FROM anon;

-- Re-enforce anon cannot access private tables/views containing names or PII
REVOKE ALL ON public.users FROM PUBLIC, anon;
REVOKE ALL ON public.public_profiles FROM PUBLIC, anon;
REVOKE ALL ON public.post_offers FROM PUBLIC, anon;
REVOKE ALL ON public.vehicles FROM PUBLIC, anon;
REVOKE ALL ON public.documents FROM PUBLIC, anon;
REVOKE ALL ON public.offers FROM PUBLIC, anon;
REVOKE ALL ON public.bookings FROM PUBLIC, anon;
REVOKE ALL ON public.booking_events FROM PUBLIC, anon;
REVOKE ALL ON public.ratings FROM PUBLIC, anon;
REVOKE ALL ON public.notifications FROM PUBLIC, anon;

-- ============================================================================
-- 4. Safe Public Posts View (no author_id, plate_number, names, phones, addresses)
-- ============================================================================

CREATE OR REPLACE VIEW public.public_posts AS
SELECT
  p.id,
  p.post_type,
  p.from_district,
  p.to_district,
  p.trip_date,
  p.trip_time,
  p.min_price,
  p.is_return_trip,
  p.cargo_type,
  p.weight_tons,
  p.budget,
  p.note,
  p.status,
  p.created_at,
  v.truck_type,
  v.body_type,
  v.capacity_tons,
  v.photo_path
FROM public.posts p
LEFT JOIN public.vehicles v ON v.id = p.vehicle_id AND p.post_type = 'truck'
WHERE p.status = 'open'
  AND p.trip_date >= public.today_dhaka()
  AND NOT public.is_user_blocked(p.author_id)
  AND (
    p.post_type = 'load'
    OR (p.post_type = 'truck' AND public.is_vehicle_approved_for_owner(p.vehicle_id, p.author_id))
  );

REVOKE ALL ON public.public_posts FROM PUBLIC;
GRANT SELECT ON public.public_posts TO anon, authenticated;

-- ============================================================================
-- 5. Automatic Matching RPC (safe public fields only)
--    Opposite type, same from & to district, date within 1 day,
--    weight <= truck capacity. Return trips sort first.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_post_matches(p_post_id uuid)
RETURNS TABLE (
  id uuid,
  post_type text,
  from_district text,
  to_district text,
  trip_date date,
  trip_time time,
  min_price integer,
  is_return_trip boolean,
  cargo_type text,
  weight_tons numeric(4,1),
  budget integer,
  note text,
  status text,
  created_at timestamptz,
  truck_type text,
  body_type text,
  capacity_tons numeric(4,1),
  photo_path text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.public_posts%ROWTYPE;
BEGIN
  SELECT * INTO v_target
  FROM public.public_posts pp
  WHERE pp.id = p_post_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_target.post_type = 'truck' THEN
    RETURN QUERY
    SELECT
      m.id,
      m.post_type,
      m.from_district,
      m.to_district,
      m.trip_date,
      m.trip_time,
      m.min_price,
      m.is_return_trip,
      m.cargo_type,
      m.weight_tons,
      m.budget,
      m.note,
      m.status,
      m.created_at,
      m.truck_type,
      m.body_type,
      m.capacity_tons,
      m.photo_path
    FROM public.public_posts m
    WHERE m.post_type = 'load'
      AND m.from_district = v_target.from_district
      AND m.to_district = v_target.to_district
      AND ABS(m.trip_date - v_target.trip_date) <= 1
      AND m.weight_tons <= v_target.capacity_tons
    ORDER BY
      ABS(m.trip_date - v_target.trip_date) ASC,
      m.created_at DESC
    LIMIT 50;
  ELSE
    RETURN QUERY
    SELECT
      m.id,
      m.post_type,
      m.from_district,
      m.to_district,
      m.trip_date,
      m.trip_time,
      m.min_price,
      m.is_return_trip,
      m.cargo_type,
      m.weight_tons,
      m.budget,
      m.note,
      m.status,
      m.created_at,
      m.truck_type,
      m.body_type,
      m.capacity_tons,
      m.photo_path
    FROM public.public_posts m
    WHERE m.post_type = 'truck'
      AND m.from_district = v_target.from_district
      AND m.to_district = v_target.to_district
      AND ABS(m.trip_date - v_target.trip_date) <= 1
      AND v_target.weight_tons <= m.capacity_tons
    ORDER BY
      m.is_return_trip DESC,
      ABS(m.trip_date - v_target.trip_date) ASC,
      m.created_at DESC
    LIMIT 50;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_post_matches(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_post_matches(uuid) TO anon, authenticated;
