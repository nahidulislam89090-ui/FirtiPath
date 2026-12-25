"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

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
  const pickupContact = String(formData.get("pickup_contact") ?? "").trim();
  const dropContact = String(formData.get("drop_contact") ?? "").trim();

  if (!pickupAddress || !dropAddress || !pickupContact || !dropContact) {
    return { ok: false, error: "addresses_required" };
  }

  const { error } = await supabase.rpc("update_booking_details", {
    p_booking_id: bookingId,
    p_pickup_address: pickupAddress,
    p_drop_address: dropAddress,
    p_pickup_contact: pickupContact,
    p_drop_contact: dropContact,
  });

  if (error) return { ok: false, error: "save" };

  revalidatePath(`/bookings/${bookingId}`);
  return { ok: true, error: null };
}
