-- Fix NULL boolean evaluation when firti.internal_tx is unset in session.
-- COALESCE(..., false) guarantees v_internal is strictly boolean (never NULL).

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
  v_internal := COALESCE(current_setting('firti.internal_tx', true) = 'offer_decision', false);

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
