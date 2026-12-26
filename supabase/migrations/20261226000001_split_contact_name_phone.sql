-- Firti Path: Split pickup_contact and drop_contact into *_contact_name and *_contact_phone
-- Keeps existing data by renaming *_contact -> *_contact_name; phone columns are nullable
-- so old bookings without a phone still open without errors.

-- ============================================================================
-- 1. Rename existing contact columns and add phone columns
-- ============================================================================

ALTER TABLE public.offers
  RENAME COLUMN pickup_contact TO pickup_contact_name;

ALTER TABLE public.offers
  RENAME COLUMN drop_contact TO drop_contact_name;

ALTER TABLE public.offers
  ADD COLUMN pickup_contact_phone text,
  ADD COLUMN drop_contact_phone text;

ALTER TABLE public.bookings
  RENAME COLUMN pickup_contact TO pickup_contact_name;

ALTER TABLE public.bookings
  RENAME COLUMN drop_contact TO drop_contact_name;

ALTER TABLE public.bookings
  ADD COLUMN pickup_contact_phone text,
  ADD COLUMN drop_contact_phone text;

-- ============================================================================
-- 2. Bangladeshi mobile normalizer (accepts Bangla or English digits -> +8801XXXXXXXXX)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.normalize_bd_phone(p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean text;
BEGIN
  IF p_raw IS NULL THEN
    RETURN NULL;
  END IF;

  v_clean := regexp_replace(
    translate(btrim(p_raw), '০১২৩৪৫৬৭৮৯', '0123456789'),
    '[\s\-\(\)]+',
    '',
    'g'
  );

  IF v_clean ~ '^\+8801[3-9][0-9]{8}$' THEN
    RETURN v_clean;
  ELSIF v_clean ~ '^8801[3-9][0-9]{8}$' THEN
    RETURN '+' || v_clean;
  ELSIF v_clean ~ '^01[3-9][0-9]{8}$' THEN
    RETURN '+88' || v_clean;
  END IF;

  RETURN NULL;
END;
$$;

-- ============================================================================
-- 3. Update enforce_offer_rules()
--    - Checks new *_contact_name and *_contact_phone on sender UPDATE lock
--    - Validates contact name (2-60 chars) & BD phone (saved as +8801XXXXXXXXX)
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
  v_pickup_name text;
  v_drop_name text;
  v_pickup_phone text;
  v_drop_phone text;
BEGIN
  v_internal := COALESCE(current_setting('firti.internal_tx', true) = 'offer_decision', false);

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
         OR NEW.pickup_contact_name IS DISTINCT FROM OLD.pickup_contact_name
         OR NEW.pickup_contact_phone IS DISTINCT FROM OLD.pickup_contact_phone
         OR NEW.drop_contact_name IS DISTINCT FROM OLD.drop_contact_name
         OR NEW.drop_contact_phone IS DISTINCT FROM OLD.drop_contact_phone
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

    v_pickup_name := btrim(COALESCE(NEW.pickup_contact_name, ''));
    v_drop_name := btrim(COALESCE(NEW.drop_contact_name, ''));
    v_pickup_phone := public.normalize_bd_phone(NEW.pickup_contact_phone);
    v_drop_phone := public.normalize_bd_phone(NEW.drop_contact_phone);

    IF NULLIF(btrim(COALESCE(NEW.pickup_address, '')), '') IS NULL
       OR NULLIF(btrim(COALESCE(NEW.drop_address, '')), '') IS NULL
       OR v_pickup_name = ''
       OR v_drop_name = ''
       OR COALESCE(NEW.pickup_contact_phone, '') = ''
       OR COALESCE(NEW.drop_contact_phone, '') = '' THEN
      RAISE EXCEPTION 'Pickup and drop addresses and contacts are required';
    END IF;

    IF length(v_pickup_name) < 2 OR length(v_pickup_name) > 60
       OR length(v_drop_name) < 2 OR length(v_drop_name) > 60 THEN
      RAISE EXCEPTION 'Contact name must be between 2 and 60 characters';
    END IF;

    IF v_pickup_phone IS NULL OR v_drop_phone IS NULL THEN
      RAISE EXCEPTION 'Valid Bangladeshi mobile number is required';
    END IF;

    NEW.pickup_address := btrim(NEW.pickup_address);
    NEW.drop_address := btrim(NEW.drop_address);
    NEW.pickup_contact_name := v_pickup_name;
    NEW.drop_contact_name := v_drop_name;
    NEW.pickup_contact_phone := v_pickup_phone;
    NEW.drop_contact_phone := v_drop_phone;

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
-- 4. Update accept_offer() to copy *_contact_name and *_contact_phone
--    (keeps exact Bangla notification strings from 20261225000005)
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
  v_rejected_sender uuid;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF public.is_user_blocked(v_caller_id) THEN
    RAISE EXCEPTION 'Blocked users cannot accept offers';
  END IF;

  SELECT * INTO v_offer FROM public.offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offer not found';
  END IF;

  SELECT * INTO v_post FROM public.posts WHERE id = v_offer.post_id FOR UPDATE;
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
  IF v_post.trip_date < public.today_dhaka() THEN
    RAISE EXCEPTION 'Cannot accept offer on a past trip date';
  END IF;
  IF public.is_user_blocked(v_offer.sender_id) THEN
    RAISE EXCEPTION 'Cannot accept offer from a blocked user';
  END IF;

  IF v_post.post_type = 'truck' THEN
    v_owner_id := v_post.author_id;
    v_customer_id := v_offer.sender_id;
    v_vehicle_id := v_post.vehicle_id;
    v_weight := v_offer.weight_tons;
    v_cargo := v_offer.cargo_type;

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

  SELECT capacity_tons INTO v_vehicle_capacity
  FROM public.vehicles
  WHERE id = v_vehicle_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vehicle not found';
  END IF;
  IF NOT public.is_vehicle_approved_for_owner(v_vehicle_id, v_owner_id) THEN
    RAISE EXCEPTION 'Truck is no longer verified';
  END IF;
  IF v_weight IS NULL OR v_weight > v_vehicle_capacity THEN
    RAISE EXCEPTION 'Weight exceeds truck capacity';
  END IF;

  PERFORM set_config('firti.internal_tx', 'offer_decision', true);

  INSERT INTO public.bookings (
    post_id, offer_id, owner_id, customer_id, vehicle_id, trip_date,
    price, cargo_type, weight_tons,
    pickup_address, drop_address,
    pickup_contact_name, pickup_contact_phone,
    drop_contact_name, drop_contact_phone,
    status
  )
  VALUES (
    v_post.id, v_offer.id, v_owner_id, v_customer_id, v_vehicle_id, v_post.trip_date,
    v_offer.price, v_cargo, v_weight,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.pickup_address ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.drop_address ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.pickup_contact_name ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.pickup_contact_phone ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.drop_contact_name ELSE NULL END,
    CASE WHEN v_post.post_type = 'truck' THEN v_offer.drop_contact_phone ELSE NULL END,
    'accepted'
  )
  RETURNING id INTO v_booking_id;

  UPDATE public.posts
  SET status = 'booked', updated_at = now()
  WHERE id = v_post.id;

  UPDATE public.offers
  SET status = 'accepted', updated_at = now()
  WHERE id = v_offer.id;

  INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
  VALUES (
    v_offer.sender_id,
    'offer_accepted',
    'অফার গ্রহণ হয়েছে',
    'আপনার অফার গ্রহণ হয়েছে এবং বুকিং তৈরি হয়েছে।',
    'booking',
    v_booking_id
  );

  FOR v_rejected_sender IN
    UPDATE public.offers
    SET status = 'rejected', updated_at = now()
    WHERE post_id = v_post.id
      AND id <> v_offer.id
      AND status = 'pending'
    RETURNING sender_id
  LOOP
    INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
    VALUES (
      v_rejected_sender,
      'offer_rejected',
      'অফার ফিরিয়ে দেওয়া হয়েছে',
      'এই পোস্টে অন্য একটি অফার গ্রহণ হয়েছে।',
      'post',
      v_post.id
    );
  END LOOP;

  INSERT INTO public.booking_events (booking_id, actor_id, from_status, to_status, note)
  VALUES (v_booking_id, v_caller_id, NULL, 'accepted', 'Offer accepted');

  PERFORM set_config('firti.internal_tx', '', true);

  RETURN v_booking_id;
END;
$$;

-- ============================================================================
-- 5. Update update_booking_details() with separate name & phone validation
-- ============================================================================

DROP FUNCTION IF EXISTS public.update_booking_details(uuid, text, text, text, text);

CREATE OR REPLACE FUNCTION public.update_booking_details(
  p_booking_id uuid,
  p_pickup_address text,
  p_drop_address text,
  p_pickup_contact_name text,
  p_pickup_contact_phone text,
  p_drop_contact_name text,
  p_drop_contact_phone text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_booking public.bookings%ROWTYPE;
  v_pickup_name text := btrim(COALESCE(p_pickup_contact_name, ''));
  v_drop_name text := btrim(COALESCE(p_drop_contact_name, ''));
  v_pickup_phone text := public.normalize_bd_phone(p_pickup_contact_phone);
  v_drop_phone text := public.normalize_bd_phone(p_drop_contact_phone);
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
     OR v_pickup_name = ''
     OR v_drop_name = ''
     OR COALESCE(p_pickup_contact_phone, '') = ''
     OR COALESCE(p_drop_contact_phone, '') = '' THEN
    RAISE EXCEPTION 'Pickup and drop addresses and contacts are required';
  END IF;

  IF length(v_pickup_name) < 2 OR length(v_pickup_name) > 60
     OR length(v_drop_name) < 2 OR length(v_drop_name) > 60 THEN
    RAISE EXCEPTION 'Contact name must be between 2 and 60 characters';
  END IF;

  IF v_pickup_phone IS NULL OR v_drop_phone IS NULL THEN
    RAISE EXCEPTION 'Valid Bangladeshi mobile number is required';
  END IF;

  UPDATE public.bookings
  SET
    pickup_address = btrim(p_pickup_address),
    drop_address = btrim(p_drop_address),
    pickup_contact_name = v_pickup_name,
    pickup_contact_phone = v_pickup_phone,
    drop_contact_name = v_drop_name,
    drop_contact_phone = v_drop_phone,
    updated_at = now()
  WHERE id = p_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_booking_details(uuid, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_booking_details(uuid, text, text, text, text, text, text) TO authenticated;

-- ============================================================================
-- 6. Update get_booking_contacts() return columns (authenticated only)
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_booking_contacts(uuid);

CREATE OR REPLACE FUNCTION public.get_booking_contacts(p_booking_id uuid)
RETURNS TABLE (
  booking_id uuid,
  owner_phone text,
  customer_phone text,
  pickup_address text,
  drop_address text,
  pickup_contact_name text,
  pickup_contact_phone text,
  drop_contact_name text,
  drop_contact_phone text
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
    v_booking.pickup_contact_name,
    v_booking.pickup_contact_phone,
    v_booking.drop_contact_name,
    v_booking.drop_contact_phone
  FROM public.users uo
  JOIN public.users uc ON uc.id = v_booking.customer_id
  WHERE uo.id = v_booking.owner_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_booking_contacts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_booking_contacts(uuid) TO authenticated;
