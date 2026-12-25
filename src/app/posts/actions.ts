"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isValidCargoType } from "@/lib/constants";
import { addDays, containsPhoneNumber, todayDhaka } from "@/lib/dates";
import { toAsciiDigits } from "@/lib/digits";
import { isValidDistrict } from "@/lib/districts";

export type PostActionResult = {
  ok: boolean;
  error: string | null;
  postId?: string;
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

function validateDateRange(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const today = todayDhaka();
  const maxDate = addDays(today, 30);
  return dateStr >= today && dateStr <= maxDate;
}

export async function createPost(formData: FormData): Promise<PostActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "auth" };
  }

  const { data: me } = await supabase
    .from("users")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!me || me.is_blocked) {
    return { ok: false, error: "forbidden" };
  }

  const postType = String(formData.get("post_type") ?? "").trim();
  const fromDistrict = String(formData.get("from_district") ?? "").trim();
  const toDistrict = String(formData.get("to_district") ?? "").trim();
  const tripDate = String(formData.get("trip_date") ?? "").trim();
  const noteRaw = String(formData.get("note") ?? "").trim();
  const note = noteRaw ? noteRaw.slice(0, 300) : null;

  if (!isValidDistrict(fromDistrict) || !isValidDistrict(toDistrict) || fromDistrict === toDistrict) {
    return { ok: false, error: "diff_districts" };
  }
  if (!validateDateRange(tripDate)) {
    return { ok: false, error: "date_range" };
  }
  if (note && containsPhoneNumber(note)) {
    return { ok: false, error: "note_phone" };
  }

  if (postType === "truck") {
    if (me.role !== "owner") return { ok: false, error: "role_truck" };
    const vehicleId = String(formData.get("vehicle_id") ?? "").trim();
    const tripTimeRaw = String(formData.get("trip_time") ?? "").trim();
    const minPrice = parseWholePrice(String(formData.get("min_price") ?? ""));
    const isReturnTrip = formData.get("is_return_trip") === "on" || formData.get("is_return_trip") === "true";

    if (!vehicleId) return { ok: false, error: "vehicle" };
    if (minPrice === null) return { ok: false, error: "price_range" };

    const { data, error } = await supabase
      .from("posts")
      .insert({
        author_id: user.id,
        post_type: "truck",
        from_district: fromDistrict,
        to_district: toDistrict,
        trip_date: tripDate,
        trip_time: tripTimeRaw || null,
        vehicle_id: vehicleId,
        min_price: minPrice,
        is_return_trip: isReturnTrip,
        note,
      })
      .select("id")
      .single();

    if (error) {
      if (error.message.includes("Phone numbers")) return { ok: false, error: "note_phone" };
      if (error.message.includes("Unverified") || error.message.includes("approved vehicle")) {
        return { ok: false, error: "unverified" };
      }
      return { ok: false, error: "save" };
    }

    revalidatePath("/posts");
    return { ok: true, error: null, postId: data.id };
  }

  if (postType === "load") {
    if (me.role !== "customer") return { ok: false, error: "role_load" };
    const cargoType = String(formData.get("cargo_type") ?? "").trim();
    const weightTons = parseWeight(String(formData.get("weight_tons") ?? ""));
    const budget = parseWholePrice(String(formData.get("budget") ?? ""));

    if (!isValidCargoType(cargoType)) return { ok: false, error: "cargo_type" };
    if (weightTons === null) return { ok: false, error: "weight_range" };
    if (budget === null) return { ok: false, error: "price_range" };

    const { data, error } = await supabase
      .from("posts")
      .insert({
        author_id: user.id,
        post_type: "load",
        from_district: fromDistrict,
        to_district: toDistrict,
        trip_date: tripDate,
        cargo_type: cargoType,
        weight_tons: weightTons,
        budget,
        is_return_trip: false,
        note,
      })
      .select("id")
      .single();

    if (error) {
      if (error.message.includes("Phone numbers")) return { ok: false, error: "note_phone" };
      return { ok: false, error: "save" };
    }

    revalidatePath("/posts");
    return { ok: true, error: null, postId: data.id };
  }

  return { ok: false, error: "save" };
}

export async function updatePost(
  postId: string,
  formData: FormData
): Promise<PostActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const { data: existing } = await supabase
    .from("posts")
    .select("id, author_id, post_type, status")
    .eq("id", postId)
    .maybeSingle();

  if (!existing || existing.author_id !== user.id || existing.status !== "open") {
    return { ok: false, error: "forbidden" };
  }

  const fromDistrict = String(formData.get("from_district") ?? "").trim();
  const toDistrict = String(formData.get("to_district") ?? "").trim();
  const tripDate = String(formData.get("trip_date") ?? "").trim();
  const noteRaw = String(formData.get("note") ?? "").trim();
  const note = noteRaw ? noteRaw.slice(0, 300) : null;

  if (!isValidDistrict(fromDistrict) || !isValidDistrict(toDistrict) || fromDistrict === toDistrict) {
    return { ok: false, error: "diff_districts" };
  }
  if (!validateDateRange(tripDate)) {
    return { ok: false, error: "date_range" };
  }
  if (note && containsPhoneNumber(note)) {
    return { ok: false, error: "note_phone" };
  }

  if (existing.post_type === "truck") {
    const tripTimeRaw = String(formData.get("trip_time") ?? "").trim();
    const minPrice = parseWholePrice(String(formData.get("min_price") ?? ""));
    const isReturnTrip = formData.get("is_return_trip") === "on" || formData.get("is_return_trip") === "true";

    if (minPrice === null) return { ok: false, error: "price_range" };

    const { error } = await supabase
      .from("posts")
      .update({
        from_district: fromDistrict,
        to_district: toDistrict,
        trip_date: tripDate,
        trip_time: tripTimeRaw || null,
        min_price: minPrice,
        is_return_trip: isReturnTrip,
        note,
      })
      .eq("id", postId)
      .eq("author_id", user.id);

    if (error) {
      if (error.message.includes("Phone numbers")) return { ok: false, error: "note_phone" };
      return { ok: false, error: "save" };
    }
  } else {
    const cargoType = String(formData.get("cargo_type") ?? "").trim();
    const weightTons = parseWeight(String(formData.get("weight_tons") ?? ""));
    const budget = parseWholePrice(String(formData.get("budget") ?? ""));

    if (!isValidCargoType(cargoType)) return { ok: false, error: "cargo_type" };
    if (weightTons === null) return { ok: false, error: "weight_range" };
    if (budget === null) return { ok: false, error: "price_range" };

    const { error } = await supabase
      .from("posts")
      .update({
        from_district: fromDistrict,
        to_district: toDistrict,
        trip_date: tripDate,
        cargo_type: cargoType,
        weight_tons: weightTons,
        budget,
        note,
      })
      .eq("id", postId)
      .eq("author_id", user.id);

    if (error) {
      if (error.message.includes("Phone numbers")) return { ok: false, error: "note_phone" };
      return { ok: false, error: "save" };
    }
  }

  revalidatePath("/posts");
  revalidatePath(`/posts/${postId}`);
  return { ok: true, error: null, postId };
}

export async function cancelPost(postId: string): Promise<PostActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return { ok: false, error: "auth" };

  const { error } = await supabase
    .from("posts")
    .update({ status: "cancelled" })
    .eq("id", postId)
    .eq("author_id", user.id)
    .eq("status", "open");

  if (error) return { ok: false, error: "save" };

  revalidatePath("/posts");
  revalidatePath(`/posts/${postId}`);
  return { ok: true, error: null };
}
