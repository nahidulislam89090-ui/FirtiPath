-- Firti Path MVP Step 5:
-- 1. Strengthen contains_phone_number() to reject any run of 9+ digits (Bangla & English).
-- 2. Fixed cargo_type allowlist helper enforced on BOTH posts and offers.
-- 3. Tighten enforce_offer_rules(): phone check in note, required truck-offer fields,
--    fixed cargo_type, and strict sender UPDATE (ONLY pending -> cancelled, no other field edits).
-- 4. Tighten enforce_post_rules(): fixed cargo_type, allow booked status inside offer_decision tx.
-- 5. Atomic RPCs: accept_offer(), reject_offer(), update_booking_details().

-- ============================================================================
-- 1. Stronger Phone Detection (Bangla + English digits, any run of 9+ digits)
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
      ) ~ '[0-9]{9,}'
  END;
$$;

-- ============================================================================
-- 2. Fixed Cargo Type Allowlist
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_valid_cargo_type(p_cargo_type text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_cargo_type IN (
    'agriculture',
    'garments',
    'construction',
    'furniture',
    'electronics',
    'packaged',
    'other'
  );
$$;

-- ============================================================================
-- 3. Updated enforce_post_rules()
--    - Enforces contains_phone_number(note) (now 9+ digits)
--    - Enforces fixed cargo_type for load posts
--    - Allows setting status='booked' ONLY inside internal offer_decision tx
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_post_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_role text;
  v_internal boolean;
BEGIN
  v_author_role := public.get_user_role(NEW.author_id);
  v_internal := (current_setting('firti.internal_tx', true) = 'offer_decision');

  IF NEW.note IS NOT NULL AND public.contains_phone_number(NEW.note) THEN
    RAISE EXCEPTION 'Phone numbers are not allowed in post note';
  END IF;

  IF NOT public.is_admin_or_service() AND NOT v_internal THEN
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
    IF NOT public.is_admin_or_service() AND NOT v_internal AND NOT public.is_owner_verified(NEW.author_id) THEN
      RAISE EXCEPTION 'Unverified owners cannot publish truck posts';
    END IF;
    IF NOT v_internal AND NOT public.is_vehicle_approved_for_owner(NEW.vehicle_id, NEW.author_id) THEN
      RAISE EXCEPTION 'Truck post must use author''s own approved vehicle';
    END IF;
  ELSIF NEW.post_type = 'load' THEN
    IF v_author_role IS DISTINCT FROM 'customer' THEN
      RAISE EXCEPTION 'Only customers can create load posts';
    END IF;
    IF NOT v_internal AND NOT public.is_valid_cargo_type(NEW.cargo_type) THEN
      RAISE EXCEPTION 'Invalid cargo type';
    END IF;
    NEW.is_return_trip := false;
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 4. Updated enforce_offer_rules()
--    - Enforces contains_phone_number(note) (9+ digits)
--    - Enforces fixed cargo_type for customer offers on truck posts
--    - Enforces required cargo/weight/addresses/contacts for truck-post offers
--    - Sender's ONLY allowed direct UPDATE is pending -> cancelled (no other field changes)
-- ============================================================================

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
  v_internal boolean;
BEGIN
  v_internal := (current_setting('firti.internal_tx', true) = 'offer_decision');

  SELECT * INTO v_post FROM public.posts WHERE id = NEW.post_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found';
  END IF;

  IF NEW.note IS NOT NULL AND public.contains_phone_number(NEW.note) THEN
    RAISE EXCEPTION 'Phone numbers are not allowed in offer note';
  END IF;

  IF NOT public.is_admin_or_service() AND NOT v_internal THEN
    IF public.is_user_blocked(NEW.sender_id) THEN
      RAISE EXCEPTION 'Blocked users cannot submit or edit offers';
    END IF;

    IF TG_OP = 'INSERT' THEN
      IF NEW.status IS DISTINCT FROM 'pending' THEN
        RAISE EXCEPTION 'New offers must have status pending';
      END IF;
      IF v_post.status <> 'open' THEN
        RAISE EXCEPTION 'Offers are only allowed on open posts';
      END IF;
      IF v_post.trip_date < public.today_dhaka() THEN
        RAISE EXCEPTION 'Offers are not allowed on past posts';
      END IF;
      IF v_post.author_id = NEW.sender_id THEN
        RAISE EXCEPTION 'Cannot offer on your own post';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      -- (2) Sender's ONLY allowed direct UPDATE is pending -> cancelled, no other field changes
      IF OLD.status <> 'pending' THEN
        RAISE EXCEPTION 'Cannot modify a decided offer';
      END IF;
      IF NEW.status IS DISTINCT FROM 'cancelled' THEN
        RAISE EXCEPTION 'Senders can only cancel their own pending offers';
      END IF;
      IF NEW.post_id IS DISTINCT FROM OLD.post_id
         OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
         OR NEW.vehicle_id IS DISTINCT FROM OLD.vehicle_id
         OR NEW.price IS DISTINCT FROM OLD.price
         OR NEW.cargo_type IS DISTINCT FROM OLD.cargo_type
         OR NEW.weight_tons IS DISTINCT FROM OLD.weight_tons
         OR NEW.pickup_address IS DISTINCT FROM OLD.pickup_address
         OR NEW.drop_address IS DISTINCT FROM OLD.drop_address
         OR NEW.pickup_contact IS DISTINCT FROM OLD.pickup_contact
         OR NEW.drop_contact IS DISTINCT FROM OLD.drop_contact
         OR NEW.note IS DISTINCT FROM OLD.note
         OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Senders cannot change offer fields';
      END IF;
      RETURN NEW;
    END IF;
  END IF;

  IF v_internal THEN
    RETURN NEW;
  END IF;

  v_sender_role := public.get_user_role(NEW.sender_id);

  IF v_post.post_type = 'truck' THEN
    IF v_sender_role IS DISTINCT FROM 'customer' THEN
      RAISE EXCEPTION 'Only customers can offer on truck posts';
    END IF;
    IF NEW.price < v_post.min_price THEN
      RAISE EXCEPTION 'Offer price cannot be below minimum price';
    END IF;
    IF NOT public.is_valid_cargo_type(NEW.cargo_type) THEN
      RAISE EXCEPTION 'Invalid cargo type';
    END IF;
    SELECT capacity_tons INTO v_vehicle_capacity
    FROM public.vehicles
    WHERE id = v_post.vehicle_id;
    IF NEW.weight_tons IS NULL OR NEW.weight_tons > v_vehicle_capacity THEN
      RAISE EXCEPTION 'Weight must not exceed truck capacity';
    END IF;
    IF NULLIF(btrim(COALESCE(NEW.pickup_address, '')), '') IS NULL
       OR NULLIF(btrim(COALESCE(NEW.drop_address, '')), '') IS NULL
       OR NULLIF(btrim(COALESCE(NEW.pickup_contact, '')), '') IS NULL
       OR NULLIF(btrim(COALESCE(NEW.drop_contact, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Pickup and drop addresses and contacts are required';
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

-- ============================================================================
-- 5. Atomic RPC: accept_offer(p_offer_id uuid) -> booking_id uuid
-- ============================================================================

CREATE OR REPLACE FUNCTION public.accept_offer(p_offer_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_offer public.offers%ROWTYPE;
  v_post public.posts%ROWTYPE;
  v_vehicle_id uuid;
  v_vehicle_capacity numeric(4,1);
  v_owner_id uuid;
  v_customer_id uuid;
  v_weight numeric(4,1);
  v_cargo text;
  v_booking_id uuid;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF public.is_user_blocked(v_caller_id) THEN
    RAISE EXCEPTION 'Blocked users cannot accept offers';
  END IF;

  -- Lock the offer row first
  SELECT * INTO v_offer
  FROM public.offers
  WHERE id = p_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offer not found';
  END IF;

  -- Lock the post row
  SELECT * INTO v_post
  FROM public.posts
  WHERE id = v_offer.post_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Post not found';
  END IF;

  IF v_post.author_id IS DISTINCT FROM v_caller_id THEN
    RAISE EXCEPTION 'Only the post author can accept an offer';
  END IF;

  IF v_post.status <> 'open' THEN
    RAISE EXCEPTION 'Post is no longer open';
  END IF;

  IF v_offer.status <> 'pending' THEN
    RAISE EXCEPTION 'Offer is no longer pending';
  END IF;

  -- (1) Recheck trip date is not in the past (Asia/Dhaka)
  IF v_post.trip_date < public.today_dhaka() THEN
    RAISE EXCEPTION 'Cannot accept offer on a past trip date';
  END IF;

  IF public.is_user_blocked(v_offer.sender_id) THEN
    RAISE EXCEPTION 'Cannot accept offer from a blocked user';
  END IF;

  -- Determine owner, customer, vehicle, weight, cargo
  IF v_post.post_type = 'truck' THEN
    v_owner_id := v_post.author_id;
    v_customer_id := v_offer.sender_id;
    v_vehicle_id := v_post.vehicle_id;
    v_weight := v_offer.weight_tons;
    v_cargo := v_offer.cargo_type;

    -- (1) Recheck price is not below the post's minimum
    IF v_offer.price < v_post.min_price THEN
      RAISE EXCEPTION 'Offer price is below minimum price';
    END IF;
  ELSE
    v_owner_id := v_offer.sender_id;
    v_customer_id := v_post.author_id;
    v_vehicle_id := v_offer.vehicle_id;
    v_weight := v_post.weight_tons;
    v_cargo := v_post.cargo_type;
  END IF;

  IF v_vehicle_id IS NULL THEN
    RAISE EXCEPTION 'Vehicle is required for booking';
  END IF;

  -- Lock the exact vehicle row so concurrent accepts on DIFFERENT posts serialize cleanly
  SELECT capacity_tons INTO v_vehicle_capacity
  FROM public.vehicles
  WHERE id = v_vehicle_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vehicle not found';
  END IF;

  -- Recheck strict per-truck verification
  IF NOT public.is_vehicle_approved_for_owner(v_vehicle_id, v_owner_id) THEN
    RAISE EXCEPTION 'Truck is no longer verified';
  END IF;

  -- (1) Recheck weight fits the truck
  IF v_weight IS NULL OR v_weight > v_vehicle_capacity THEN
    RAISE EXCEPTION 'Weight exceeds truck capacity';
  END IF;

  -- Enter internal transaction mode so triggers allow atomic state updates
  PERFORM set_config('firti.internal_tx', 'offer_decision', true);

  INSERT INTO public.bookings (
    post_id,
    offer_id,
    owner_id,
    customer_id,
    vehicle_id,
    trip_date,
    price,
    cargo_type,
    weight_tons,
    pickup_address,
    drop_address,
    pickup_contact,
    drop_contact,
    status
  )
  VALUES (
    v_post.id,
    v_offer.id,
    v_owner_id,
    v_customer_id,
    v_vehicle_id,
    v_post.trip_date,
    v_offer.price,
    v_cargo,
    v_weight,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.pickup_address ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.drop_address ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.pickup_contact ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.drop_contact ELSE NULL END,
    'accepted'
  )
  RETURNING id INTO v_booking_id;

  UPDATE public.posts
  SET status = 'booked', updated_at = now()
  WHERE id = v_post.id;

  UPDATE public.offers
  SET status = 'accepted', updated_at = now()
  WHERE id = v_offer.id;

  UPDATE public.offers
  SET status = 'rejected', updated_at = now()
  WHERE post_id = v_post.id
    AND id <> v_offer.id
    AND status = 'pending';

  INSERT INTO public.booking_events (booking_id, actor_id, from_status, to_status, note)
  VALUES (v_booking_id, v_caller_id, NULL, 'accepted', 'Offer accepted');

  PERFORM set_config('firti.internal_tx', '', true);

  RETURN v_booking_id;
END;
$$;

-- ============================================================================
-- 6. Atomic RPC: reject_offer(p_offer_id uuid)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reject_offer(p_offer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_offer public.offers%ROWTYPE;
  v_post public.posts%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF public.is_user_blocked(v_caller_id) THEN
    RAISE EXCEPTION 'Blocked users cannot reject offers';
  END IF;

  SELECT * INTO v_offer
  FROM public.offers
  WHERE id = p_offer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offer not found';
  END IF;

  SELECT * INTO v_post
  FROM public.posts
  WHERE id = v_offer.post_id
  FOR UPDATE;

  IF v_post.author_id IS DISTINCT FROM v_caller_id THEN
    RAISE EXCEPTION 'Only the post author can reject an offer';
  END IF;

  IF v_post.status <> 'open' THEN
    RAISE EXCEPTION 'Post is no longer open';
  END IF;

  IF v_offer.status <> 'pending' THEN
    RAISE EXCEPTION 'Offer is no longer pending';
  END IF;

  PERFORM set_config('firti.internal_tx', 'offer_decision', true);

  UPDATE public.offers
  SET status = 'rejected', updated_at = now()
  WHERE id = v_offer.id;

  PERFORM set_config('firti.internal_tx', '', true);
END;
$$;

-- ============================================================================
-- 7. RPC: update_booking_details() — Customer adds addresses/contacts after acceptance
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_booking_details(
  p_booking_id uuid,
  p_pickup_address text,
  p_drop_address text,
  p_pickup_contact text,
  p_drop_contact text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF public.is_user_blocked(v_caller_id) THEN
    RAISE EXCEPTION 'Blocked users cannot update booking details';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.customer_id IS DISTINCT FROM v_caller_id THEN
    RAISE EXCEPTION 'Only the customer can update pickup and drop details';
  END IF;

  IF v_booking.status <> 'accepted' THEN
    RAISE EXCEPTION 'Addresses and contacts can only be updated while status is accepted';
  END IF;

  IF NULLIF(btrim(COALESCE(p_pickup_address, '')), '') IS NULL
     OR NULLIF(btrim(COALESCE(p_drop_address, '')), '') IS NULL
     OR NULLIF(btrim(COALESCE(p_pickup_contact, '')), '') IS NULL
     OR NULLIF(btrim(COALESCE(p_drop_contact, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Pickup and drop addresses and contacts are required';
  END IF;

  UPDATE public.bookings
  SET
    pickup_address = btrim(p_pickup_address),
    drop_address = btrim(p_drop_address),
    pickup_contact = btrim(p_pickup_contact),
    drop_contact = btrim(p_drop_contact),
    updated_at = now()
  WHERE id = p_booking_id;
END;
$$;

-- ============================================================================
-- 8. Grants for New RPCs
-- ============================================================================

REVOKE ALL ON FUNCTION public.accept_offer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_offer(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.reject_offer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_offer(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.update_booking_details(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_booking_details(uuid, text, text, text, text) TO authenticated;
