import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client with service_role key.
 * Use strictly for signing short-lived URLs of already-verified public post photos.
 * Never import in client components or expose keys.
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
 * Signs photo paths ONLY if they belong to a currently visible truck post in `public.public_posts`.
 */
export async function getPublicPostPhotoUrls(
  photoPaths: (string | null | undefined)[]
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(
    new Set(photoPaths.filter((p): p is string => Boolean(p && p.trim())))
  );
  const result = new Map<string, string>();
  if (uniquePaths.length === 0) return result;

  const supabase = createServiceClient();

  // Verify paths belong strictly to publicly visible open truck posts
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
