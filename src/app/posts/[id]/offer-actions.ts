"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isValidCargoType } from "@/lib/constants";
import { containsPhoneNumber } from "@/lib/dates";
import { toAsciiDigits, normalizeBdPhone } from "@/lib/digits";

export type OfferActionResult = {
  ok: boolean;
  error: string | null;
  bookingId?: string;
};

function parseWholePrice(raw: string): number | null {
  const cleaned = toAsciiDigits(raw).replace(/,/g, "").trim();
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isInteger(n) || n < 500 || n > 500000) return null;
  return n;
}

function parseWeight(raw: string): number | null {
  const cleaned = toAsciiDigits(raw).trim();
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0.5 || n > 40) return null;
  return Math.round(n * 10) / 10;
}

export async function submitOffer(formData: FormData): Promise<OfferActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const postId = String(formData.get("post_id") ?? "").trim();
  const postType = String(formData.get("post_type") ?? "").trim();
  const price = parseWholePrice(String(formData.get("price") ?? ""));
  const noteRaw = String(formData.get("note") ?? "").trim();
  const note = noteRaw ? noteRaw.slice(0, 300) : null;

  if (!postId) return { ok: false, error: "save" };
  if (price === null) return { ok: false, error: "price_range" };
  if (note && containsPhoneNumber(note)) return { ok: false, error: "note_phone" };

  if (postType === "truck") {
    const cargoType = String(formData.get("cargo_type") ?? "").trim();
    const weightTons = parseWeight(String(formData.get("weight_tons") ?? ""));
    const pickupAddress = String(formData.get("pickup_address") ?? "").trim();
    const dropAddress = String(formData.get("drop_address") ?? "").trim();
    const pickupContactName = String(formData.get("pickup_contact_name") ?? "").trim();
    const pickupContactPhoneRaw = String(formData.get("pickup_contact_phone") ?? "").trim();
    const dropContactName = String(formData.get("drop_contact_name") ?? "").trim();
    const dropContactPhoneRaw = String(formData.get("drop_contact_phone") ?? "").trim();

    if (!isValidCargoType(cargoType)) return { ok: false, error: "cargo_type" };
    if (weightTons === null) return { ok: false, error: "weight_range" };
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

    const { error } = await supabase.from("offers").insert({
      post_id: postId,
      sender_id: user.id,
      price,
      cargo_type: cargoType,
      weight_tons: weightTons,
      pickup_address: pickupAddress,
      drop_address: dropAddress,
      pickup_contact_name: pickupContactName,
      pickup_contact_phone: pickupContactPhone,
      drop_contact_name: dropContactName,
      drop_contact_phone: dropContactPhone,
      note,
    });

    if (error) {
      if (error.code === "23505") return { ok: false, error: "already_pending" };
      if (error.message.includes("minimum price")) return { ok: false, error: "below_min" };
      if (error.message.includes("capacity")) return { ok: false, error: "capacity" };
      if (error.message.includes("Phone numbers")) return { ok: false, error: "note_phone" };
      if (error.message.includes("Contact name")) return { ok: false, error: "contact_name" };
      if (error.message.includes("mobile number")) return { ok: false, error: "contact_phone" };
      if (error.message.includes("open posts")) return { ok: false, error: "post_closed" };
      return { ok: false, error: "save" };
    }
  } else if (postType === "load") {
    const vehicleId = String(formData.get("vehicle_id") ?? "").trim();
    if (!vehicleId) return { ok: false, error: "vehicle" };

    const { error } = await supabase.from("offers").insert({
      post_id: postId,
      sender_id: user.id,
      vehicle_id: vehicleId,
      price,
      note,
    });

    if (error) {
      if (error.code === "23505") return { ok: false, error: "already_pending" };
      if (error.message.includes("capacity")) return { ok: false, error: "capacity" };
      if (error.message.includes("Unverified") || error.message.includes("approved vehicle")) {
        return { ok: false, error: "unverified" };
      }
      if (error.message.includes("Phone numbers")) return { ok: false, error: "note_phone" };
      if (error.message.includes("open posts")) return { ok: false, error: "post_closed" };
      return { ok: false, error: "save" };
    }
  } else {
    return { ok: false, error: "save" };
  }

  revalidatePath(`/posts/${postId}`);
  revalidatePath("/me");
  return { ok: true, error: null };
}

export async function cancelOffer(offerId: string, postId: string): Promise<OfferActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const { error } = await supabase
    .from("offers")
    .update({ status: "cancelled" })
    .eq("id", offerId)
    .eq("sender_id", user.id)
    .eq("status", "pending");

  if (error) return { ok: false, error: "save" };

  revalidatePath(`/posts/${postId}`);
  revalidatePath("/me");
  return { ok: true, error: null };
}

export async function acceptOffer(offerId: string, postId: string): Promise<OfferActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const { data: bookingId, error } = await supabase.rpc("accept_offer", {
    p_offer_id: offerId,
  });

  if (error || !bookingId) {
    const msg = error?.message ?? "";
    if (msg.includes("bookings_one_active_vehicle_per_date") || msg.includes("duplicate key")) {
      return { ok: false, error: "truck_busy" };
    }
    if (msg.includes("no longer open") || msg.includes("no longer pending")) {
      return { ok: false, error: "post_closed" };
    }
    return { ok: false, error: "save" };
  }

  revalidatePath(`/posts/${postId}`);
  revalidatePath("/posts");
  revalidatePath("/me");
  return { ok: true, error: null, bookingId: String(bookingId) };
}

export async function rejectOffer(offerId: string, postId: string): Promise<OfferActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const { error } = await supabase.rpc("reject_offer", {
    p_offer_id: offerId,
  });

  if (error) return { ok: false, error: "save" };

  revalidatePath(`/posts/${postId}`);
  revalidatePath("/me");
  return { ok: true, error: null };
}
