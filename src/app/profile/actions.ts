"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidDistrict } from "@/lib/districts";
import { getServerLang } from "@/lib/i18n-server";

export type ProfileUpdateState = {
  error: string | null;
  ok: boolean;
};

export async function updateProfile(
  formData: FormData
): Promise<ProfileUpdateState> {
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
