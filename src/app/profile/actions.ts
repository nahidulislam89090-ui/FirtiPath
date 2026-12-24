"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidDistrict } from "@/lib/districts";
import { toAsciiDigits } from "@/lib/digits";
import {
  isValidTruckType,
  normalizePlate,
  type DocType,
} from "@/lib/constants";
import { getServerLang } from "@/lib/i18n-server";

export type ActionState = {
  error: string | null;
  ok: boolean;
};

function isSafeOwnerStoragePath(
  path: string,
  ownerId: string,
  allowedExts: string[]
): boolean {
  if (!path || path.includes("..") || !path.startsWith(`${ownerId}/`)) {
    return false;
  }
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return allowedExts.includes(ext);
}

export async function updateProfile(
  formData: FormData
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "auth", ok: false };
  }

  const name = String(formData.get("name") ?? "").trim();
  const district = String(formData.get("district") ?? "").trim();

  if (name.length < 2 || name.length > 80) {
    return { error: "name", ok: false };
  }
  if (!isValidDistrict(district)) {
    return { error: "district", ok: false };
  }

  const lang = await getServerLang();

  const { error } = await supabase
    .from("users")
    .update({ name, district, language: lang })
    .eq("id", user.id);

  if (error) {
    return { error: "save", ok: false };
  }

  revalidatePath("/profile");
  return { error: null, ok: true };
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function saveVehicle(formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "auth", ok: false };
  }

  const { data: me } = await supabase
    .from("users")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!me || me.role !== "owner" || me.is_blocked) {
    return { error: "forbidden", ok: false };
  }

  const vehicleId = String(formData.get("vehicle_id") ?? "").trim();
  const truckType = String(formData.get("truck_type") ?? "").trim();
  const bodyType = String(formData.get("body_type") ?? "").trim();
  const plateNumber = normalizePlate(String(formData.get("plate_number") ?? ""));
  const capRaw = toAsciiDigits(String(formData.get("capacity_tons") ?? "").trim());
  const capacityTons = Number(capRaw);
  const photoPath = String(formData.get("photo_path") ?? "").trim();

  if (!isValidTruckType(truckType)) {
    return { error: "truck_type", ok: false };
  }
  if (bodyType !== "open" && bodyType !== "covered") {
    return { error: "body_type", ok: false };
  }
  if (plateNumber.length < 6 || plateNumber.length > 25) {
    return { error: "plate", ok: false };
  }
  if (!Number.isFinite(capacityTons) || capacityTons < 0.5 || capacityTons > 40) {
    return { error: "capacity", ok: false };
  }

  if (photoPath && !isSafeOwnerStoragePath(photoPath, user.id, ["jpg", "jpeg", "png", "webp"])) {
    return { error: "photo", ok: false };
  }

  if (vehicleId) {
    const updatePayload: {
      truck_type: string;
      body_type: string;
      plate_number: string;
      capacity_tons: number;
      photo_path?: string;
    } = {
      truck_type: truckType,
      body_type: bodyType,
      plate_number: plateNumber,
      capacity_tons: capacityTons,
    };
    if (photoPath) {
      updatePayload.photo_path = photoPath;
    }

    const { error } = await supabase
      .from("vehicles")
      .update(updatePayload)
      .eq("id", vehicleId)
      .eq("owner_id", user.id);

    if (error) {
      if (error.code === "23505") {
        return { error: "plate_duplicate", ok: false };
      }
      return { error: "save", ok: false };
    }
  } else {
    const { error } = await supabase.from("vehicles").insert({
      owner_id: user.id,
      truck_type: truckType,
      body_type: bodyType,
      plate_number: plateNumber,
      capacity_tons: capacityTons,
      photo_path: photoPath || null,
    });

    if (error) {
      if (error.code === "23505") {
        return { error: "plate_duplicate", ok: false };
      }
      return { error: "save", ok: false };
    }
  }

  revalidatePath("/profile");
  revalidatePath("/admin");
  return { error: null, ok: true };
}

export async function saveDocument(formData: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "auth", ok: false };
  }

  const { data: me } = await supabase
    .from("users")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!me || me.role !== "owner" || me.is_blocked) {
    return { error: "forbidden", ok: false };
  }

  const docType = String(formData.get("doc_type") ?? "").trim() as DocType;
  const vehicleIdRaw = String(formData.get("vehicle_id") ?? "").trim();
  const storagePath = String(formData.get("storage_path") ?? "").trim();

  const validDocTypes: DocType[] = ["nid", "license", "registration", "fitness"];
  if (!validDocTypes.includes(docType)) {
    return { error: "doc_type", ok: false };
  }

  const needsVehicle = docType === "registration" || docType === "fitness";
  const vehicleId = needsVehicle ? vehicleIdRaw : null;
  if (needsVehicle && !vehicleId) {
    return { error: "vehicle_required", ok: false };
  }

  if (!isSafeOwnerStoragePath(storagePath, user.id, ["jpg", "jpeg", "png", "webp", "pdf"])) {
    return { error: "path", ok: false };
  }

  // Upsert logic without reusing storage_path (always a brand new immutable file path)
  let query = supabase
    .from("documents")
    .select("id")
    .eq("owner_id", user.id)
    .eq("doc_type", docType);

  query = vehicleId ? query.eq("vehicle_id", vehicleId) : query.is("vehicle_id", null);

  const { data: existing } = await query.maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("documents")
      .update({ storage_path: storagePath })
      .eq("id", existing.id)
      .eq("owner_id", user.id);

    if (error) {
      return { error: "save", ok: false };
    }
  } else {
    const { error } = await supabase.from("documents").insert({
      owner_id: user.id,
      vehicle_id: vehicleId,
      doc_type: docType,
      storage_path: storagePath,
    });

    if (error) {
      return { error: "save", ok: false };
    }
  }

  revalidatePath("/profile");
  revalidatePath("/admin");
  return { error: null, ok: true };
}
