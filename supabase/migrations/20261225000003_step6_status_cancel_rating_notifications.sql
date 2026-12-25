-- Firti Path MVP Step 6:
-- 1. Rating rules: block phone numbers (9+ digits) in comment, block blocked users.
-- 2. Notifications column protection: users can update ONLY is_read, no other column.
-- 3. Automatic notifications on new offer, offer accepted, offer rejected, status change, cancel.
-- 4. Atomic booking status transitions: advance_booking_status() (row-locked, strict linear, role-gated, blocks blocked users).
-- 5. Atomic cancel before pickup: cancel_booking() (row-locked, accepted only, required reason, cancels post, frees truck date, blocks blocked users).
-- 6. 24-hour auto-complete: auto_complete_delivered_bookings() (row-locked SKIP LOCKED for concurrency safety) + pg_cron schedule.

-- ============================================================================
-- 1. Ratings: reject blocked users & phone numbers in comment
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_rating_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
BEGIN
  IF NOT public.is_admin_or_service() AND public.is_user_blocked(NEW.rater_id) THEN
    RAISE EXCEPTION 'Blocked users cannot submit ratings';
  END IF;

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

  IF NEW.comment IS NOT NULL AND public.contains_phone_number(NEW.comment) THEN
    RAISE EXCEPTION 'Phone numbers are not allowed in rating comment';
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. Notifications: users can update ONLY is_read (no other column)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_notification_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_or_service() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.type IS DISTINCT FROM OLD.type
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.body IS DISTINCT FROM OLD.body
       OR NEW.entity_type IS DISTINCT FROM OLD.entity_type
       OR NEW.entity_id IS DISTINCT FROM OLD.entity_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Users can only update is_read on notifications';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notifications_enforce_update ON public.notifications;
CREATE TRIGGER notifications_enforce_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.enforce_notification_update();

-- ============================================================================
-- 3. Automatic notification trigger when a new offer is submitted
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_on_new_offer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_id uuid;
BEGIN
  SELECT author_id INTO v_author_id FROM public.posts WHERE id = NEW.post_id;
  IF v_author_id IS NOT NULL AND v_author_id <> NEW.sender_id THEN
    INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
    VALUES (
      v_author_id,
      'new_offer',
      'নতুন অফার এসেছে',
      'আপনার পোস্টে একটি নতুন অফার এসেছে।',
      'post',
      NEW.post_id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS offers_notify_on_insert ON public.offers;
CREATE TRIGGER offers_notify_on_insert
  AFTER INSERT ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_new_offer();

-- ============================================================================
-- 4. Update accept_offer() and reject_offer() to emit notifications atomically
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

  -- Notify winner
  INSERT INTO public.notifications (user_id, type, title, body, entity_type, entity_id)
  VALUES (
    v_offer.sender_id,
    'offer_accepted',
    'অফার গৃহীত হয়েছে',
    'আপনার অফারটি গ্রহণ করা হয়েছে এবং বুকিং তৈরি হয়েছে।',
    'booking',
    v_booking_id
  );

  -- Reject and notify all other pending offers on this post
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
      'অফার প্রত্যাখ্যাত হয়েছে',
      'এই পোস্টে অন্য একটি অফার গ্রহণ করা হয়েছে।',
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
    'অফার প্রত্যাখ্যাত হয়েছে',
    'আপনার অফারটি প্রত্যাখ্যান করা হয়েছে। আপনি চাইলে আবার অফার করতে পারেন।',
    'post',
    v_post.id
  );

  PERFORM set_config('firti.internal_tx', '', true);
END;
$$;

-- ============================================================================
-- 5. Atomic RPC: advance_booking_status(p_booking_id, p_next_status)
--    accepted -> picked_up -> in_transit -> delivered (owner only)
--    delivered -> completed (customer confirms)
--    No skipping, no backwards, blocked users rejected, row-locked (FOR UPDATE).
-- ============================================================================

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
    v_title := 'যাত্রা শুরু হয়েছে';
    v_body := 'আপনার মাল এখন গন্তব্যের পথে রয়েছে।';

  ELSIF v_booking.status = 'in_transit' AND p_next_status = 'delivered' THEN
    IF v_caller_id <> v_booking.owner_id THEN
      RAISE EXCEPTION 'Only the owner can mark delivered';
    END IF;
    v_notify_user := v_booking.customer_id;
    v_title := 'ডেলিভারি সম্পন্ন হয়েছে';
    v_body := 'ট্রাক মালিক ডেলিভারি চিহ্নিত করেছেন। অনুগ্রহ করে নিশ্চিত করুন।';

  ELSIF v_booking.status = 'delivered' AND p_next_status = 'completed' THEN
    IF v_caller_id <> v_booking.customer_id THEN
      RAISE EXCEPTION 'Only the customer can confirm completed';
    END IF;
    v_notify_user := v_booking.owner_id;
    v_title := 'বুকিং সম্পন্ন হয়েছে';
    v_body := 'গ্রাহক ডেলিভারি নিশ্চিত করেছেন। এখন রেটিং দিতে পারেন।';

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

-- ============================================================================
-- 6. Atomic RPC: cancel_booking(p_booking_id, p_reason)
--    Either side may cancel ONLY while status = 'accepted' (before pickup), with reason.
--    Cancels the post as well; truck's date becomes free via partial unique index.
-- ============================================================================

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
    'অপর পক্ষ বুকিংটি বাতিল করেছেন।',
    'booking',
    p_booking_id
  );
END;
$$;

-- ============================================================================
-- 7. 24-Hour Auto-Complete Function (concurrency-safe via FOR UPDATE SKIP LOCKED)
--    Callable ONLY by postgres/pg_cron/service_role (never anon/authenticated).
-- ============================================================================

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
      (v_booking.owner_id, 'status_change', 'বুকিং সম্পন্ন হয়েছে', '২৪ ঘণ্টা পর বুকিং স্বয়ংক্রিয়ভাবে সম্পন্ন হয়েছে।', 'booking', v_booking.id),
      (v_booking.customer_id, 'status_change', 'বুকিং সম্পন্ন হয়েছে', '২৪ ঘণ্টা পর বুকিং স্বয়ংক্রিয়ভাবে সম্পন্ন হয়েছে।', 'booking', v_booking.id);

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- Grants
REVOKE ALL ON FUNCTION public.advance_booking_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_booking_status(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_booking(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.auto_complete_delivered_bookings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_complete_delivered_bookings() TO service_role;

-- Schedule pg_cron job every 15 minutes (enables extension if permitted)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'auto-complete-delivered-bookings';

    PERFORM cron.schedule(
      'auto-complete-delivered-bookings',
      '*/15 * * * *',
      'SELECT public.auto_complete_delivered_bookings();'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Could not schedule pg_cron automatically: %', SQLERRM;
END;
$$;
