import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createServerSupabaseClient } from "./server";

/**
 * Server-only Supabase client with service_role key.
 * Use strictly for signing short-lived URLs of already-verified visible post photos
 * for AUTHENTICATED users only. Never import in client components or expose keys.
 */
export function createServiceClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

/**
 * Signs photo paths ONLY for authenticated users and ONLY if they belong to a
 * currently visible truck post in `public.public_posts`.
 */
export async function getPublicPostPhotoUrls(
  photoPaths: (string | null | undefined)[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const uniquePaths = Array.from(
    new Set(photoPaths.filter((p): p is string => Boolean(p && p.trim())))
  );
  if (uniquePaths.length === 0) return result;

  // Require an authenticated session before signing any photo URL
  const userClient = await createServerSupabaseClient();
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return result;

  const supabase = createServiceClient();

  const { data: visiblePosts } = await supabase
    .from("public_posts")
    .select("photo_path")
    .eq("post_type", "truck")
    .in("photo_path", uniquePaths);

  const allowedPaths = Array.from(
    new Set(
      (visiblePosts ?? [])
        .map((r) => r.photo_path as string | null)
        .filter((p): p is string => Boolean(p))
    )
  );
  if (allowedPaths.length === 0) return result;

  const { data: signed } = await supabase.storage
    .from("vehicles")
    .createSignedUrls(allowedPaths, 60);

  for (const item of signed ?? []) {
    if (item.path && item.signedUrl) {
      result.set(item.path, item.signedUrl);
    }
  }

  return result;
}
