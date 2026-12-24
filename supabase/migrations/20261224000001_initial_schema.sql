-- Firti Path MVP: Initial Schema, Constraints, Views, Triggers, RLS & Storage Policies
-- Rules follow PRD.md (wins over Frontend Specification v1.1 PDF where they differ).

-- ============================================================================
-- 1. Helper Functions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_jwt_role()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), ''),
    current_setting('role', true)
  );
$$;

CREATE OR REPLACE FUNCTION public.today_dhaka()
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT (now() AT TIME ZONE 'Asia/Dhaka')::date;
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. Tables (9 tables per PRD Section 5)
-- ============================================================================

CREATE TABLE public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text NOT NULL UNIQUE,
  role text CHECK (role IN ('owner', 'customer', 'admin')),
  name text,
  district text,
  is_blocked boolean NOT NULL DEFAULT false,
  language text NOT NULL DEFAULT 'bn' CHECK (language IN ('bn', 'en')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  truck_type text NOT NULL,
  body_type text NOT NULL CHECK (body_type IN ('open', 'covered')),
  plate_number text NOT NULL UNIQUE,
  capacity_tons numeric(4,1) NOT NULL CHECK (capacity_tons >= 0.5 AND capacity_tons <= 40),
  photo_path text,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid REFERENCES public.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('nid', 'license', 'registration', 'fitness')),
  storage_path text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid REFERENCES public.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documents_vehicle_required_for_vehicle_docs CHECK (
    (doc_type IN ('registration', 'fitness') AND vehicle_id IS NOT NULL)
    OR doc_type IN ('nid', 'license')
  )
);

CREATE TABLE public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  post_type text NOT NULL CHECK (post_type IN ('truck', 'load')),
  from_district text NOT NULL,
  to_district text NOT NULL,
  trip_date date NOT NULL,
  trip_time time,
  vehicle_id uuid REFERENCES public.vehicles(id),
  min_price integer CHECK (min_price IS NULL OR (min_price >= 500 AND min_price <= 500000)),
  is_return_trip boolean NOT NULL DEFAULT true,
  cargo_type text,
  weight_tons numeric(4,1) CHECK (weight_tons IS NULL OR (weight_tons >= 0.5 AND weight_tons <= 40)),
  budget integer CHECK (budget IS NULL OR (budget >= 500 AND budget <= 500000)),
  note text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'booked', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT posts_diff_districts CHECK (from_district <> to_district),
  CONSTRAINT posts_type_fields CHECK (
    (post_type = 'truck' AND vehicle_id IS NOT NULL AND min_price IS NOT NULL)
    OR
    (post_type = 'load' AND cargo_type IS NOT NULL AND weight_tons IS NOT NULL AND budget IS NOT NULL)
  )
);

CREATE TABLE public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  vehicle_id uuid REFERENCES public.vehicles(id),
  price integer NOT NULL CHECK (price >= 500 AND price <= 500000),
  cargo_type text,
  weight_tons numeric(4,1) CHECK (weight_tons IS NULL OR (weight_tons >= 0.5 AND weight_tons <= 40)),
  pickup_address text,
  drop_address text,
  pickup_contact text,
  drop_contact text,
  note text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- (g) One pending offer per sender per post
CREATE UNIQUE INDEX offers_one_pending_per_sender_post
  ON public.offers (post_id, sender_id)
  WHERE status = 'pending';

CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL UNIQUE REFERENCES public.posts(id),
  offer_id uuid NOT NULL UNIQUE REFERENCES public.offers(id),
  owner_id uuid NOT NULL REFERENCES public.users(id),
  customer_id uuid NOT NULL REFERENCES public.users(id),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id),
  trip_date date NOT NULL,
  price integer NOT NULL CHECK (price >= 500 AND price <= 500000),
  cargo_type text,
  weight_tons numeric(4,1) CHECK (weight_tons IS NULL OR (weight_tons >= 0.5 AND weight_tons <= 40)),
  pickup_address text,
  drop_address text,
  pickup_contact text,
  drop_contact text,
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'picked_up', 'in_transit', 'delivered', 'completed', 'cancelled')),
  cancel_reason text,
  cancelled_by uuid REFERENCES public.users(id),
  delivered_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One active booking per truck per date (PRD Section 6)
CREATE UNIQUE INDEX bookings_one_active_vehicle_per_date
  ON public.bookings (vehicle_id, trip_date)
  WHERE status IN ('accepted', 'picked_up', 'in_transit', 'delivered');

CREATE TABLE public.booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.users(id),
  from_status text,
  to_status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES public.users(id),
  ratee_id uuid NOT NULL REFERENCES public.users(id),
  stars integer NOT NULL CHECK (stars >= 1 AND stars <= 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ratings_one_per_party UNIQUE (booking_id, rater_id),
  CONSTRAINT ratings_no_self CHECK (rater_id <> ratee_id)
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('new_offer', 'offer_accepted', 'offer_rejected', 'status_change', 'booking_cancelled')),
  title text NOT NULL,
  body text,
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. Security Helper Functions (SECURITY DEFINER)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_blocked = false
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_service()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_jwt_role() = 'service_role' OR public.is_admin();
$$;

CREATE OR REPLACE FUNCTION public.is_user_blocked(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_blocked FROM public.users WHERE id = p_user_id),
    true
  );
$$;

CREATE OR REPLACE FUNCTION public.get_user_role(p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = p_user_id;
$$;

-- (a) An owner is verified ONLY with an approved vehicle AND approved NID,
--     license, registration and fitness documents.
CREATE OR REPLACE FUNCTION public.is_owner_verified(p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = p_owner_id
      AND u.role = 'owner'
      AND u.is_blocked = false
      AND EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.owner_id = p_owner_id AND d.doc_type = 'nid' AND d.status = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.owner_id = p_owner_id AND d.doc_type = 'license' AND d.status = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.vehicles v
        WHERE v.owner_id = p_owner_id
          AND v.verification_status = 'approved'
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
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_vehicle_approved_for_owner(p_vehicle_id uuid, p_owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.id = p_vehicle_id
      AND v.owner_id = p_owner_id
      AND v.verification_status = 'approved'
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
      AND v.verification_status = 'approved'
  );
$$;

-- ============================================================================
-- 4. Triggers (Server-side enforcement)
-- ============================================================================

CREATE TRIGGER users_touch_updated_at BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER vehicles_touch_updated_at BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER documents_touch_updated_at BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER posts_touch_updated_at BEFORE UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER offers_touch_updated_at BEFORE UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER bookings_touch_updated_at BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- (d) Protect users.role, users.phone, users.is_blocked
CREATE OR REPLACE FUNCTION public.enforce_user_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_or_service() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role = 'admin' THEN
        RAISE EXCEPTION 'Cannot set admin role';
      END IF;
      IF NEW.is_blocked THEN
        RAISE EXCEPTION 'Cannot set is_blocked on insert';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.phone IS DISTINCT FROM OLD.phone THEN
        RAISE EXCEPTION 'Users cannot change phone number';
      END IF;
      IF NEW.is_blocked IS DISTINCT FROM OLD.is_blocked THEN
        RAISE EXCEPTION 'Users cannot change is_blocked';
      END IF;
      IF NEW.role = 'admin' THEN
        RAISE EXCEPTION 'Cannot set admin role';
      END IF;
      IF OLD.role IS NOT NULL AND NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Role cannot be changed once set';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_enforce_rules
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.enforce_user_rules();

-- (h) Blocking a user cancels all of their pending offers
CREATE OR REPLACE FUNCTION public.cancel_offers_on_block()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.is_blocked = false AND NEW.is_blocked = true THEN
    UPDATE public.offers
    SET status = 'cancelled', updated_at = now()
    WHERE sender_id = NEW.id
      AND status = 'pending';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_cancel_offers_on_block
  AFTER UPDATE OF is_blocked ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.cancel_offers_on_block();

-- (c) Protect vehicle verification/review fields; editing approved vehicle resets to pending
CREATE OR REPLACE FUNCTION public.enforce_vehicle_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_or_service() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.verification_status IS DISTINCT FROM 'pending'
         OR NEW.rejection_reason IS NOT NULL
         OR NEW.reviewed_by IS NOT NULL
         OR NEW.reviewed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Users cannot set verification status or reviewer fields';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
        RAISE EXCEPTION 'Cannot change vehicle owner';
      END IF;
      IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
         OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
         OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
         OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
        RAISE EXCEPTION 'Users cannot change verification status or reviewer fields';
      END IF;
      IF OLD.verification_status = 'approved' AND (
        NEW.truck_type IS DISTINCT FROM OLD.truck_type
        OR NEW.body_type IS DISTINCT FROM OLD.body_type
        OR NEW.plate_number IS DISTINCT FROM OLD.plate_number
        OR NEW.capacity_tons IS DISTINCT FROM OLD.capacity_tons
        OR NEW.photo_path IS DISTINCT FROM OLD.photo_path
      ) THEN
        NEW.verification_status := 'pending';
        NEW.rejection_reason := NULL;
        NEW.reviewed_by := NULL;
        NEW.reviewed_at := NULL;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER vehicles_enforce_rules
  BEFORE INSERT OR UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_vehicle_rules();

-- (c) Protect document verification/review fields; replacing document resets to pending
CREATE OR REPLACE FUNCTION public.enforce_document_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.vehicle_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.vehicles v
      WHERE v.id = NEW.vehicle_id AND v.owner_id = NEW.owner_id
    ) THEN
      RAISE EXCEPTION 'Document vehicle must belong to the same owner';
    END IF;
  END IF;

  IF NOT public.is_admin_or_service() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status IS DISTINCT FROM 'pending'
         OR NEW.rejection_reason IS NOT NULL
         OR NEW.reviewed_by IS NOT NULL
         OR NEW.reviewed_at IS NOT NULL THEN
        RAISE EXCEPTION 'Users cannot set document status or reviewer fields';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.owner_id IS DISTINCT FROM OLD.owner_id
         OR NEW.doc_type IS DISTINCT FROM OLD.doc_type
         OR NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id THEN
        RAISE EXCEPTION 'Cannot change document ownership or type';
      END IF;
      IF NEW.status IS DISTINCT FROM OLD.status
         OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
         OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
         OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
        RAISE EXCEPTION 'Users cannot change document status or reviewer fields';
      END IF;
      IF NEW.storage_path IS DISTINCT FROM OLD.storage_path THEN
        NEW.status := 'pending';
        NEW.rejection_reason := NULL;
        NEW.reviewed_by := NULL;
        NEW.reviewed_at := NULL;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER documents_enforce_rules
  BEFORE INSERT OR UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.enforce_document_rules();

-- (b) & (d) Enforce post rules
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

CREATE TRIGGER posts_enforce_rules
  BEFORE INSERT OR UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_post_rules();

-- Editing an open post rejects its pending offers (PRD Section 3.2)
CREATE OR REPLACE FUNCTION public.reject_offers_on_post_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'open' AND NEW.status = 'open' AND (
    NEW.from_district IS DISTINCT FROM OLD.from_district
    OR NEW.to_district IS DISTINCT FROM OLD.to_district
    OR NEW.trip_date IS DISTINCT FROM OLD.trip_date
    OR NEW.trip_time IS DISTINCT FROM OLD.trip_time
    OR NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id
    OR NEW.min_price IS DISTINCT FROM OLD.min_price
    OR NEW.is_return_trip IS DISTINCT FROM OLD.is_return_trip
    OR NEW.cargo_type IS DISTINCT FROM OLD.cargo_type
    OR NEW.weight_tons IS DISTINCT FROM OLD.weight_tons
    OR NEW.budget IS DISTINCT FROM OLD.budget
    OR NEW.note IS DISTINCT FROM OLD.note
  ) THEN
    UPDATE public.offers
    SET status = 'rejected', updated_at = now()
    WHERE post_id = NEW.id AND status = 'pending';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER posts_reject_offers_on_edit
  AFTER UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.reject_offers_on_post_edit();

-- (b) Enforce offer rules (opposite role, own approved vehicle, min price, capacity)
CREATE OR REPLACE FUNCTION public.enforce_offer_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_post public.posts%ROWTYPE;
  v_sender_role text;
  v_vehicle_capacity numeric(4,1);
BEGIN
  SELECT * INTO v_post FROM public.posts WHERE id = NEW.post_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found';
  END IF;

  IF NOT public.is_admin_or_service() THEN
    IF public.is_user_blocked(NEW.sender_id) THEN
      RAISE EXCEPTION 'Blocked users cannot submit offers';
    END IF;

    IF TG_OP = 'INSERT' THEN
      IF NEW.status IS DISTINCT FROM 'pending' THEN
        RAISE EXCEPTION 'New offers must have status pending';
      END IF;
      IF v_post.status <> 'open' THEN
        RAISE EXCEPTION 'Offers are only allowed on open posts';
      END IF;
      IF v_post.author_id = NEW.sender_id THEN
        RAISE EXCEPTION 'Cannot offer on your own post';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.post_id IS DISTINCT FROM OLD.post_id
         OR NEW.sender_id IS DISTINCT FROM OLD.sender_id THEN
        RAISE EXCEPTION 'Cannot change offer post or sender';
      END IF;
      IF NEW.status IS DISTINCT FROM OLD.status AND NOT (OLD.status = 'pending' AND NEW.status = 'cancelled') THEN
        RAISE EXCEPTION 'Senders can only cancel their own pending offers';
      END IF;
    END IF;
  END IF;

  v_sender_role := public.get_user_role(NEW.sender_id);

  IF v_post.post_type = 'truck' THEN
    IF v_sender_role IS DISTINCT FROM 'customer' THEN
      RAISE EXCEPTION 'Only customers can offer on truck posts';
    END IF;
    IF NEW.price < v_post.min_price THEN
      RAISE EXCEPTION 'Offer price cannot be below minimum price';
    END IF;
    SELECT capacity_tons INTO v_vehicle_capacity
    FROM public.vehicles
    WHERE id = v_post.vehicle_id;
    IF NEW.weight_tons IS NULL OR NEW.weight_tons > v_vehicle_capacity THEN
      RAISE EXCEPTION 'Weight must not exceed truck capacity';
    END IF;
  ELSIF v_post.post_type = 'load' THEN
    IF v_sender_role IS DISTINCT FROM 'owner' THEN
      RAISE EXCEPTION 'Only owners can offer on load posts';
    END IF;
    IF NOT public.is_admin_or_service() AND NOT public.is_owner_verified(NEW.sender_id) THEN
      RAISE EXCEPTION 'Unverified owners cannot submit offers';
    END IF;
    IF NEW.vehicle_id IS NULL OR NOT public.is_vehicle_approved_for_owner(NEW.vehicle_id, NEW.sender_id) THEN
      RAISE EXCEPTION 'Owner offer must use sender''s own approved vehicle';
    END IF;
    SELECT capacity_tons INTO v_vehicle_capacity
    FROM public.vehicles
    WHERE id = NEW.vehicle_id;
    IF v_post.weight_tons > v_vehicle_capacity THEN
      RAISE EXCEPTION 'Selected truck capacity is less than load weight';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER offers_enforce_rules
  BEFORE INSERT OR UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_offer_rules();

-- (i) Ratings allowed ONLY after booking status = 'completed'
CREATE OR REPLACE FUNCTION public.enforce_rating_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = NEW.booking_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;
  IF v_booking.status <> 'completed' THEN
    RAISE EXCEPTION 'Ratings are allowed only after booking is completed';
  END IF;
  IF NOT (
    (NEW.rater_id = v_booking.owner_id AND NEW.ratee_id = v_booking.customer_id)
    OR
    (NEW.rater_id = v_booking.customer_id AND NEW.ratee_id = v_booking.owner_id)
  ) THEN
    RAISE EXCEPTION 'Only booking parties can rate each other';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER ratings_enforce_rules
  BEFORE INSERT ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_rating_rules();

-- ============================================================================
-- 5. Safe Views & Controlled RPCs
-- ============================================================================

-- (e) Public vehicle view: NO plate_number, owner_id, or review fields
CREATE OR REPLACE VIEW public.public_vehicles AS
SELECT
  id,
  truck_type,
  body_type,
  capacity_tons,
  photo_path,
  verification_status
FROM public.vehicles
WHERE verification_status = 'approved';

-- (f) Safe profile view for authenticated users: name, district, rating, is_verified (NO phone)
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  u.id,
  u.name,
  u.district,
  u.role,
  CASE WHEN u.role = 'owner' THEN public.is_owner_verified(u.id) ELSE false END AS is_verified,
  COALESCE(ROUND(AVG(r.stars)::numeric, 1), 0) AS rating_avg,
  COUNT(r.id)::integer AS rating_count
FROM public.users u
LEFT JOIN public.ratings r ON r.ratee_id = u.id
WHERE u.is_blocked = false
  AND u.role IN ('owner', 'customer')
GROUP BY u.id, u.name, u.district, u.role;

-- Safe view for post authors to see offers on their posts WITHOUT contact/address before acceptance
CREATE OR REPLACE VIEW public.post_offers AS
SELECT
  o.id,
  o.post_id,
  o.sender_id,
  o.vehicle_id,
  o.price,
  o.cargo_type,
  o.weight_tons,
  o.note,
  o.status,
  o.created_at,
  o.updated_at
FROM public.offers o
JOIN public.posts p ON p.id = o.post_id
WHERE p.author_id = auth.uid() OR public.is_admin();

-- (f) Booking contacts RPC: reveals other party's phone & exact addresses ONLY after acceptance
CREATE OR REPLACE FUNCTION public.get_booking_contacts(p_booking_id uuid)
RETURNS TABLE (
  booking_id uuid,
  owner_phone text,
  customer_phone text,
  pickup_address text,
  drop_address text,
  pickup_contact text,
  drop_contact text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF NOT (auth.uid() = v_booking.owner_id OR auth.uid() = v_booking.customer_id OR public.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized to view booking contacts';
  END IF;

  IF v_booking.status NOT IN ('accepted', 'picked_up', 'in_transit', 'delivered', 'completed') THEN
    RAISE EXCEPTION 'Contacts are available only after booking acceptance';
  END IF;

  RETURN QUERY
  SELECT
    v_booking.id,
    uo.phone,
    uc.phone,
    v_booking.pickup_address,
    v_booking.drop_address,
    v_booking.pickup_contact,
    v_booking.drop_contact
  FROM public.users uo
  JOIN public.users uc ON uc.id = v_booking.customer_id
  WHERE uo.id = v_booking.owner_id;
END;
$$;

-- ============================================================================
-- 6. Row Level Security (RLS) on ALL 9 Tables
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- users: private to self and admin
CREATE POLICY users_select_self_or_admin ON public.users
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY users_insert_self ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() AND role IS DISTINCT FROM 'admin' AND is_blocked = false);

CREATE POLICY users_update_self_or_admin ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- vehicles: private to owner and admin (public uses public_vehicles view)
CREATE POLICY vehicles_select_owner_or_admin ON public.vehicles
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY vehicles_insert_owner ON public.vehicles
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND public.get_user_role(auth.uid()) = 'owner' AND NOT public.is_user_blocked(auth.uid()));

CREATE POLICY vehicles_update_owner_or_admin ON public.vehicles
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

-- documents: strictly private to owner and admin
CREATE POLICY documents_select_owner_or_admin ON public.documents
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY documents_insert_owner ON public.documents
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND public.get_user_role(auth.uid()) = 'owner' AND NOT public.is_user_blocked(auth.uid()));

CREATE POLICY documents_update_owner_or_admin ON public.documents
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY documents_delete_owner_or_admin ON public.documents
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

-- posts: public sees only open, non-past, non-blocked posts
CREATE POLICY posts_select_public_open ON public.posts
  FOR SELECT TO anon, authenticated
  USING (
    (status = 'open' AND trip_date >= public.today_dhaka() AND NOT public.is_user_blocked(author_id))
    OR author_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY posts_insert_author ON public.posts
  FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND status = 'open' AND NOT public.is_user_blocked(auth.uid()));

CREATE POLICY posts_update_author_or_admin ON public.posts
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin())
  WITH CHECK (author_id = auth.uid() OR public.is_admin());

-- offers: direct SELECT only for sender and admin (post author uses post_offers view without contacts/addresses)
CREATE POLICY offers_select_sender_or_admin ON public.offers
  FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR public.is_admin());

CREATE POLICY offers_insert_sender ON public.offers
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND status = 'pending' AND NOT public.is_user_blocked(auth.uid()));

CREATE POLICY offers_update_sender_or_admin ON public.offers
  FOR UPDATE TO authenticated
  USING (sender_id = auth.uid() OR public.is_admin())
  WITH CHECK (sender_id = auth.uid() OR public.is_admin());

-- bookings: only booking parties and admin (writes go through server/RPC in Step 5+)
CREATE POLICY bookings_select_party_or_admin ON public.bookings
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR customer_id = auth.uid() OR public.is_admin());

CREATE POLICY bookings_insert_admin_only ON public.bookings
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY bookings_update_admin_only ON public.bookings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- booking_events: only booking parties and admin
CREATE POLICY booking_events_select_party_or_admin ON public.booking_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id
        AND (b.owner_id = auth.uid() OR b.customer_id = auth.uid())
    )
    OR public.is_admin()
  );

CREATE POLICY booking_events_insert_admin_only ON public.booking_events
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- ratings: readable by booking parties and admin; insert once after completed
CREATE POLICY ratings_select_party_or_admin ON public.ratings
  FOR SELECT TO authenticated
  USING (rater_id = auth.uid() OR ratee_id = auth.uid() OR public.is_admin());

CREATE POLICY ratings_insert_party_completed ON public.ratings
  FOR INSERT TO authenticated
  WITH CHECK (
    rater_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id
        AND b.status = 'completed'
        AND (
          (b.owner_id = auth.uid() AND b.customer_id = ratee_id)
          OR
          (b.customer_id = auth.uid() AND b.owner_id = ratee_id)
        )
    )
  );

-- notifications: strictly own rows only
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- ============================================================================
-- 7. Grants
-- ============================================================================

REVOKE ALL ON public.public_vehicles FROM PUBLIC;
GRANT SELECT ON public.public_vehicles TO anon, authenticated;

REVOKE ALL ON public.public_profiles FROM PUBLIC;
GRANT SELECT ON public.public_profiles TO authenticated;

REVOKE ALL ON public.post_offers FROM PUBLIC;
GRANT SELECT ON public.post_offers TO authenticated;

REVOKE ALL ON FUNCTION public.get_booking_contacts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_booking_contacts(uuid) TO authenticated;

-- ============================================================================
-- 8. Storage Buckets & Policies
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('documents', 'documents', false),
  ('vehicles', 'vehicles', false)
ON CONFLICT (id) DO NOTHING;

-- documents bucket: strictly private to owner (folder = auth.uid()) and admin
CREATE POLICY storage_documents_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

CREATE POLICY storage_documents_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY storage_documents_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

CREATE POLICY storage_documents_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

-- vehicles bucket: public ONLY for approved trucks; owner and admin always have access
CREATE POLICY storage_vehicles_select_approved_or_owner ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'vehicles'
    AND (
      public.is_approved_vehicle_photo(name)
      OR (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

CREATE POLICY storage_vehicles_insert_owner ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'vehicles'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY storage_vehicles_update_owner_or_admin ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'vehicles'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'vehicles'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

CREATE POLICY storage_vehicles_delete_owner_or_admin ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'vehicles'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );
