"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { containsPhoneNumber } from "@/lib/dates";
import { normalizeBdPhone } from "@/lib/digits";

export type BookingActionResult = {
  ok: boolean;
  error: string | null;
};

export async function saveBookingDetails(
  bookingId: string,
  formData: FormData
): Promise<BookingActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const pickupAddress = String(formData.get("pickup_address") ?? "").trim();
  const dropAddress = String(formData.get("drop_address") ?? "").trim();
  const pickupContactName = String(formData.get("pickup_contact_name") ?? "").trim();
  const pickupContactPhoneRaw = String(formData.get("pickup_contact_phone") ?? "").trim();
  const dropContactName = String(formData.get("drop_contact_name") ?? "").trim();
  const dropContactPhoneRaw = String(formData.get("drop_contact_phone") ?? "").trim();

  if (!pickupAddress || !dropAddress || !pickupContactName || !dropContactName || !pickupContactPhoneRaw || !dropContactPhoneRaw) {
    return { ok: false, error: "addresses_required" };
  }
  if (pickupContactName.length < 2 || pickupContactName.length > 60 || dropContactName.length < 2 || dropContactName.length > 60) {
    return { ok: false, error: "contact_name" };
  }
  const pickupContactPhone = normalizeBdPhone(pickupContactPhoneRaw);
  const dropContactPhone = normalizeBdPhone(dropContactPhoneRaw);
  if (!pickupContactPhone || !dropContactPhone) {
    return { ok: false, error: "contact_phone" };
  }

  const { error } = await supabase.rpc("update_booking_details", {
    p_booking_id: bookingId,
    p_pickup_address: pickupAddress,
    p_drop_address: dropAddress,
    p_pickup_contact_name: pickupContactName,
    p_pickup_contact_phone: pickupContactPhone,
    p_drop_contact_name: dropContactName,
    p_drop_contact_phone: dropContactPhone,
  });

  if (error) {
    if (error.message.includes("Contact name")) return { ok: false, error: "contact_name" };
    if (error.message.includes("mobile number")) return { ok: false, error: "contact_phone" };
    return { ok: false, error: "save" };
  }

  revalidatePath(`/bookings/${bookingId}`);
  return { ok: true, error: null };
}

export async function advanceBookingStatus(
  bookingId: string,
  nextStatus: "picked_up" | "in_transit" | "delivered" | "completed"
): Promise<BookingActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const { error } = await supabase.rpc("advance_booking_status", {
    p_booking_id: bookingId,
    p_next_status: nextStatus,
  });

  if (error) {
    if (error.message.includes("Blocked")) return { ok: false, error: "blocked" };
    return { ok: false, error: "save" };
  }

  revalidatePath(`/bookings/${bookingId}`);
  revalidatePath("/me");
  revalidatePath("/notifications");
  return { ok: true, error: null };
}

export async function cancelBooking(
  bookingId: string,
  reason: string
): Promise<BookingActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    return { ok: false, error: "reason_required" };
  }

  const { error } = await supabase.rpc("cancel_booking", {
    p_booking_id: bookingId,
    p_reason: cleanReason,
  });

  if (error) {
    if (error.message.includes("Blocked")) return { ok: false, error: "blocked" };
    if (error.message.includes("reason")) return { ok: false, error: "reason_required" };
    return { ok: false, error: "save" };
  }

  revalidatePath(`/bookings/${bookingId}`);
  revalidatePath("/me");
  revalidatePath("/posts");
  revalidatePath("/notifications");
  return { ok: true, error: null };
}

export async function submitRating(
  bookingId: string,
  rateeId: string,
  stars: number,
  comment: string
): Promise<BookingActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return { ok: false, error: "stars" };
  }

  const cleanComment = comment.trim().slice(0, 300);
  if (cleanComment && containsPhoneNumber(cleanComment)) {
    return { ok: false, error: "note_phone" };
  }

  const { error } = await supabase.from("ratings").insert({
    booking_id: bookingId,
    rater_id: user.id,
    ratee_id: rateeId,
    stars,
    comment: cleanComment || null,
  });

  if (error) {
    if (error.message.includes("Phone numbers")) return { ok: false, error: "note_phone" };
    if (error.message.includes("Blocked")) return { ok: false, error: "blocked" };
    return { ok: false, error: "save" };
  }

  revalidatePath(`/bookings/${bookingId}`);
  return { ok: true, error: null };
}
