-- Firti Path: Step 7b Bangla notification text polish ONLY (no logic changes).
-- Uses "ট্রাক মালিক" and "মালের মালিক" consistently; "বাতিল" means cancel only.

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
    pickup_address, drop_address, pickup_contact, drop_contact, status
  )
  VALUES (
    v_post.id, v_offer.id, v_owner_id, v_customer_id, v_vehicle_id, v_post.trip_date,
    v_offer.price, v_cargo, v_weight,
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

  SELECT * INTO v_offer FROM public.offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offer not found';
  END IF;

  SELECT * INTO v_post FROM public.posts WHERE id = v_offer.post_id FOR UPDATE;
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

  INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
  VALUES (
    v_offer.sender_id,
    'offer_rejected',
    'অফার ফিরিয়ে দেওয়া হয়েছে',
    'আপনার অফার ফিরিয়ে দেওয়া হয়েছে। চাইলে আবার অফার করতে পারেন।',
    'post',
    v_post.id
  );

  PERFORM set_config('firti.internal_tx', '', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_booking_status(
  p_booking_id uuid,
  p_next_status text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_booking public.bookings%ROWTYPE;
  v_notify_user uuid;
  v_title text;
  v_body text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF public.is_user_blocked(v_caller_id) THEN
    RAISE EXCEPTION 'Blocked users cannot change booking status';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_caller_id <> v_booking.owner_id AND v_caller_id <> v_booking.customer_id THEN
    RAISE EXCEPTION 'Not authorized to update this booking';
  END IF;

  IF v_booking.status = 'accepted' AND p_next_status = 'picked_up' THEN
    IF v_caller_id <> v_booking.owner_id THEN
      RAISE EXCEPTION 'Only the owner can mark picked_up';
    END IF;
    v_notify_user := v_booking.customer_id;
    v_title := 'মাল তোলা হয়েছে';
    v_body := 'ট্রাক মালিক মাল তুলেছেন।';

  ELSIF v_booking.status = 'picked_up' AND p_next_status = 'in_transit' THEN
    IF v_caller_id <> v_booking.owner_id THEN
      RAISE EXCEPTION 'Only the owner can mark in_transit';
    END IF;
    v_notify_user := v_booking.customer_id;
    v_title := 'রওনা দিয়েছে';
    v_body := 'আপনার মাল এখন গন্তব্যের পথে আছে।';

  ELSIF v_booking.status = 'in_transit' AND p_next_status = 'delivered' THEN
    IF v_caller_id <> v_booking.owner_id THEN
      RAISE EXCEPTION 'Only the owner can mark delivered';
    END IF;
    v_notify_user := v_booking.customer_id;
    v_title := 'মাল পৌঁছে গেছে';
    v_body := 'ট্রাক মালিক জানিয়েছেন মাল পৌঁছে গেছে। দয়া করে নিশ্চিত করুন।';

  ELSIF v_booking.status = 'delivered' AND p_next_status = 'completed' THEN
    IF v_caller_id <> v_booking.customer_id THEN
      RAISE EXCEPTION 'Only the customer can confirm completed';
    END IF;
    v_notify_user := v_booking.owner_id;
    v_title := 'বুকিং সম্পন্ন হয়েছে';
    v_body := 'মালের মালিক ডেলিভারি নিশ্চিত করেছেন। এখন রেটিং দিতে পারেন।';

  ELSE
    RAISE EXCEPTION 'Invalid status transition from % to %', v_booking.status, p_next_status;
  END IF;

  UPDATE public.bookings
  SET
    status = p_next_status,
    delivered_at = CASE WHEN p_next_status = 'delivered' THEN now() ELSE delivered_at END,
    completed_at = CASE WHEN p_next_status = 'completed' THEN now() ELSE completed_at END,
    updated_at = now()
  WHERE id = p_booking_id;

  INSERT INTO public.booking_events (booking_id, actor_id, from_status, to_status, note)
  VALUES (p_booking_id, v_caller_id, v_booking.status, p_next_status, NULL);

  INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
  VALUES (v_notify_user, 'status_change', v_title, v_body, 'booking', p_booking_id);

  RETURN p_next_status;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_booking(
  p_booking_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_booking public.bookings%ROWTYPE;
  v_clean_reason text := btrim(COALESCE(p_reason, ''));
  v_other_user uuid;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF public.is_user_blocked(v_caller_id) THEN
    RAISE EXCEPTION 'Blocked users cannot cancel bookings';
  END IF;

  IF length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'Cancellation reason is required';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_caller_id <> v_booking.owner_id AND v_caller_id <> v_booking.customer_id THEN
    RAISE EXCEPTION 'Not authorized to cancel this booking';
  END IF;

  IF v_booking.status <> 'accepted' THEN
    RAISE EXCEPTION 'Booking can only be cancelled before pickup';
  END IF;

  PERFORM set_config('firti.internal_tx', 'offer_decision', true);

  UPDATE public.bookings
  SET
    status = 'cancelled',
    cancel_reason = left(v_clean_reason, 300),
    cancelled_by = v_caller_id,
    updated_at = now()
  WHERE id = p_booking_id;

  UPDATE public.posts
  SET status = 'cancelled', updated_at = now()
  WHERE id = v_booking.post_id;

  PERFORM set_config('firti.internal_tx', '', true);

  v_other_user := CASE
    WHEN v_caller_id = v_booking.owner_id THEN v_booking.customer_id
    ELSE v_booking.owner_id
  END;

  INSERT INTO public.booking_events (booking_id, actor_id, from_status, to_status, note)
  VALUES (p_booking_id, v_caller_id, v_booking.status, 'cancelled', left(v_clean_reason, 300));

  INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
  VALUES (
    v_other_user,
    'booking_cancelled',
    'বুকিং বাতিল হয়েছে',
    'অন্য পক্ষ বুকিং বাতিল করেছেন।',
    'booking',
    p_booking_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.auto_complete_delivered_bookings()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_count integer := 0;
BEGIN
  FOR v_booking IN
    SELECT *
    FROM public.bookings
    WHERE status = 'delivered'
      AND delivered_at IS NOT NULL
      AND delivered_at <= now() - interval '24 hours'
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.bookings
    SET
      status = 'completed',
      completed_at = now(),
      updated_at = now()
    WHERE id = v_booking.id;

    INSERT INTO public.booking_events (booking_id, actor_id, from_status, to_status, note)
    VALUES (v_booking.id, NULL, 'delivered', 'completed', 'Auto-completed after 24 hours');

    INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
    VALUES
      (v_booking.owner_id, 'status_change', 'বুকিং সম্পন্ন হয়েছে', '২৪ ঘণ্টা পর বুকিং নিজে থেকেই সম্পন্ন হয়েছে।', 'booking', v_booking.id),
      (v_booking.customer_id, 'status_change', 'বুকিং সম্পন্ন হয়েছে', '২৪ ঘণ্টা পর বুকিং নিজে থেকেই সম্পন্ন হয়েছে।', 'booking', v_booking.id);

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;
