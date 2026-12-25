import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { PostCard, type PublicPostRow } from "@/components/PostCard";
import { toBanglaDigits } from "@/lib/digits";
import { isValidDistrict } from "@/lib/districts";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { getPublicPostPhotoUrls } from "@/lib/supabase/public-photos";
import { createClient } from "@/lib/supabase/server";
import { PostsFilters } from "./PostsFilters";

const PAGE_SIZE = 20;

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const lang = await getServerLang();
  const t = getMessages(lang);
  const params = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let role: "owner" | "customer" | "admin" | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (
      profile?.role === "owner" ||
      profile?.role === "customer" ||
      profile?.role === "admin"
    ) {
      role = profile.role;
    }
  }

  // Enforce post type from signed-in role on the server (ignore ?type= tampering for owners/customers)
  const rawType = typeof params.type === "string" ? params.type : "";
  const effectiveType: "" | "truck" | "load" =
    role === "owner"
      ? "load"
      : role === "customer"
        ? "truck"
        : rawType === "truck" || rawType === "load"
          ? rawType
          : "";

  const rawFrom = typeof params.from === "string" ? params.from : "";
  const from = isValidDistrict(rawFrom) ? rawFrom : "";
  const rawTo = typeof params.to === "string" ? params.to : "";
  const to = isValidDistrict(rawTo) ? rawTo : "";
  const rawDate = typeof params.date === "string" ? params.date : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : "";
  const rawPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  let query = supabase
    .from("public_posts")
    .select("*", { count: "exact" });

  if (effectiveType) query = query.eq("post_type", effectiveType);
  if (from) query = query.eq("from_district", from);
  if (to) query = query.eq("to_district", to);
  if (date) query = query.eq("trip_date", date);

  const rangeStart = (page - 1) * PAGE_SIZE;
  const rangeEnd = rangeStart + PAGE_SIZE - 1;

  const { data, error, count } = await query
    .order("is_return_trip", { ascending: false })
    .order("trip_date", { ascending: true })
    .order("created_at", { ascending: false })
    .range(rangeStart, rangeEnd);

  const posts = (data ?? []) as PublicPostRow[];
  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const photoMap = await getPublicPostPhotoUrls(
    posts.map((p) => (p.post_type === "truck" ? p.photo_path : null))
  );

  function buildPageHref(targetPage: number): string {
    const sp = new URLSearchParams();
    if (effectiveType) sp.set("type", effectiveType);
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    if (date) sp.set("date", date);
    if (targetPage > 1) sp.set("page", String(targetPage));
    const qs = sp.toString();
    return qs ? `/posts?${qs}` : "/posts";
  }

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pb-24 pt-6 sm:space-y-6 sm:py-8">
        <PostsFilters
          lang={lang}
          role={role}
          initialFrom={from}
          initialTo={to}
          initialDate={date}
          initialType={effectiveType}
        />

        {error && (
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <p role="alert" className="text-base font-semibold text-[#D64545]">
              {t.postsError}
            </p>
          </section>
        )}

        {!error && posts.length === 0 && (
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <p className="text-base text-[#0B1F33]/80">{t.postsEmpty}</p>
          </section>
        )}

        {!error && posts.length > 0 && (
          <div className="space-y-3">
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                lang={lang}
                photoUrl={post.photo_path ? photoMap.get(post.photo_path) : null}
              />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav
            aria-label={t.paginationAria}
            className="flex items-center justify-between gap-2 rounded-xl bg-white p-4"
          >
            {page > 1 ? (
              <Link
                href={buildPageHref(page - 1)}
                className="flex min-h-12 items-center px-4 text-sm font-semibold text-[#1B7F79]"
              >
                {t.prevPage}
              </Link>
            ) : (
              <span className="min-h-12 px-4" />
            )}

            <span className="text-sm text-[#0B1F33]">
              {t.pageLabel} {lang === "bn" ? toBanglaDigits(page) : page} /{" "}
              {lang === "bn" ? toBanglaDigits(totalPages) : totalPages}
            </span>

            {page < totalPages ? (
              <Link
                href={buildPageHref(page + 1)}
                className="flex min-h-12 items-center px-4 text-sm font-semibold text-[#1B7F79]"
              >
                {t.nextPage}
              </Link>
            ) : (
              <span className="min-h-12 px-4" />
            )}
          </nav>
        )}
      </main>
    </div>
  );
}
