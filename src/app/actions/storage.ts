"use server";

import { createClient } from "@/lib/supabase/server";

export type SignedUrlResult = {
  url: string | null;
  error: string | null;
};

/**
 * Returns a short-lived (60s) signed URL for a private file in `documents` or `vehicles`.
 * Caller must be either the file's owner (path prefix `<uid>/`) or an unblocked admin.
 */
export async function getSignedFileUrl(
  bucket: "documents" | "vehicles",
  path: string
): Promise<SignedUrlResult> {
  if (bucket !== "documents" && bucket !== "vehicles") {
    return { url: null, error: "invalid_bucket" };
  }

  const cleanPath = path.trim();
  if (!cleanPath || cleanPath.includes("..") || cleanPath.startsWith("/")) {
    return { url: null, error: "invalid_path" };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { url: null, error: "auth" };
  }

  const { data: me } = await supabase
    .from("users")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  const isAdmin = me?.role === "admin" && !me?.is_blocked;
  const isOwnerOfPath = cleanPath.startsWith(`${user.id}/`);

  if (!isAdmin && !isOwnerOfPath) {
    return { url: null, error: "forbidden" };
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(cleanPath, 60);

  if (error || !data?.signedUrl) {
    return { url: null, error: "failed" };
  }

  return { url: data.signedUrl, error: null };
}
