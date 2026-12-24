"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type AdminActionState = {
  ok: boolean;
  error: string | null;
};

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { supabase: null, adminId: null, error: "auth" as const };
  }

  const { data: me } = await supabase
    .from("users")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!me || me.role !== "admin" || me.is_blocked) {
    return { supabase: null, adminId: null, error: "forbidden" as const };
  }

  return { supabase, adminId: user.id, error: null };
}

export async function reviewVehicle(
  vehicleId: string,
  decision: "approved" | "rejected",
  reason: string
): Promise<AdminActionState> {
  const { supabase, adminId, error: authErr } = await requireAdmin();
  if (!supabase || !adminId) return { ok: false, error: authErr };

  const cleanReason = reason.trim();
  if (decision === "rejected" && cleanReason.length < 3) {
    return { ok: false, error: "reason_required" };
  }

  const { error } = await supabase
    .from("vehicles")
    .update({
      verification_status: decision,
      rejection_reason: decision === "rejected" ? cleanReason : null,
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", vehicleId);

  if (error) return { ok: false, error: "failed" };

  revalidatePath("/admin");
  revalidatePath("/profile");
  return { ok: true, error: null };
}

export async function reviewDocument(
  documentId: string,
  decision: "approved" | "rejected",
  reason: string
): Promise<AdminActionState> {
  const { supabase, adminId, error: authErr } = await requireAdmin();
  if (!supabase || !adminId) return { ok: false, error: authErr };

  const cleanReason = reason.trim();
  if (decision === "rejected" && cleanReason.length < 3) {
    return { ok: false, error: "reason_required" };
  }

  const { error } = await supabase
    .from("documents")
    .update({
      status: decision,
      rejection_reason: decision === "rejected" ? cleanReason : null,
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", documentId);

  if (error) return { ok: false, error: "failed" };

  revalidatePath("/admin");
  revalidatePath("/profile");
  return { ok: true, error: null };
}

export async function setUserBlocked(
  targetUserId: string,
  blocked: boolean
): Promise<AdminActionState> {
  const { supabase, adminId, error: authErr } = await requireAdmin();
  if (!supabase || !adminId) return { ok: false, error: authErr };

  if (targetUserId === adminId) {
    return { ok: false, error: "cannot_block_self" };
  }

  const { error } = await supabase
    .from("users")
    .update({ is_blocked: blocked })
    .eq("id", targetUserId);

  if (error) return { ok: false, error: "failed" };

  revalidatePath("/admin");
  revalidatePath("/profile");
  return { ok: true, error: null };
}
