"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isValidDistrict } from "@/lib/districts";
import { getServerLang } from "@/lib/i18n-server";

export type OnboardingState = {
  error: string | null;
  ok: boolean;
};

export async function completeOnboarding(
  formData: FormData
): Promise<OnboardingState> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "auth", ok: false };
  }

  const roleRaw = String(formData.get("role") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const district = String(formData.get("district") ?? "").trim();

  if (roleRaw !== "owner" && roleRaw !== "customer") {
    return { error: "role", ok: false };
  }
  if (name.length < 2 || name.length > 80) {
    return { error: "name", ok: false };
  }
  if (!isValidDistrict(district)) {
    return { error: "district", ok: false };
  }

  // Always derive phone from the verified Supabase Auth session (never client input)
  const rawPhone = user.phone ?? "";
  const phone = rawPhone.startsWith("+") ? rawPhone : `+${rawPhone}`;
  if (!/^\+8801[3-9]\d{8}$/.test(phone) && !rawPhone) {
    return { error: "save", ok: false };
  }

  const lang = await getServerLang();

  const { data: existing } = await supabase
    .from("users")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (existing) {
    // Role cannot be changed once set; DB trigger also enforces this
    const payload = existing.role
      ? { name, district, language: lang }
      : { role: roleRaw, name, district, language: lang };

    const { error: updateErr } = await supabase
      .from("users")
      .update(payload)
      .eq("id", user.id);

    if (updateErr) {
      return { error: "save", ok: false };
    }
  } else {
    const { error: insertErr } = await supabase.from("users").insert({
      id: user.id,
      phone: phone || rawPhone,
      role: roleRaw,
      name,
      district,
      language: lang,
    });

    if (insertErr) {
      return { error: "save", ok: false };
    }
  }

  revalidatePath("/profile");
  revalidatePath("/onboarding");
  return { error: null, ok: true };
}
