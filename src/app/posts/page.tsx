import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { PostCard, type PublicPostRow } from "@/components/PostCard";
import { todayDhaka } from "@/lib/dates";
import { toBanglaDigits } from "@/lib/digits";
import { DISTRICTS, isValidDistrict } from "@/lib/districts";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { getPublicPostPhotoUrls } from "@/lib/supabase/public-photos";
import { createClient } from "@/lib/supabase/server";

const PAGE_SIZE = 20;

export default async function PostsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const lang = await getServerLang();
  const t = getMessages(lang);
  const params = await searchParams;

  const rawType = typeof params.type === "string" ? params.type : "";
  const type = rawType === "truck" || rawType === "load" ? rawType : "";
  const rawFrom = typeof params.from === "string" ? params.from : "";
  const from = isValidDistrict(rawFrom) ? rawFrom : "";
  const rawTo = typeof params.to === "string" ? params.to : "";
  const to = isValidDistrict(rawTo) ? rawTo : "";
  const rawDate = typeof params.date === "string" ? params.date : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : "";
  const rawPage = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const supabase = await createClient();
  let query = supabase
    .from("public_posts")
    .select("*", { count: "exact" });

  if (type) query = query.eq("post_type", type);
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
    if (type) sp.set("type", type);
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
      <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
        <section className="rounded-xl bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-semibold text-[#12355B]">
              {t.postsTitle}
            </h1>
            <Link
              href="/posts/new"
              className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {type === "load" ? t.postLoadBtn : t.postTruckBtn}
            </Link>
          </div>

          <form action="/posts" method="GET" className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                name="from"
                defaultValue={from}
                aria-label={t.fromDistrict}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              >
                <option value="">{t.fromDistrict}: {t.anyDistrict}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === "bn" ? d.bn : d.en}
                  </option>
                ))}
              </select>

              <select
                name="to"
                defaultValue={to}
                aria-label={t.toDistrict}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              >
                <option value="">{t.toDistrict}: {t.anyDistrict}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === "bn" ? d.bn : d.en}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                name="type"
                defaultValue={type}
                aria-label={t.postTypeAll}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              >
                <option value="">{t.postTypeAll}</option>
                <option value="truck">{t.postTypeTruck}</option>
                <option value="load">{t.postTypeLoad}</option>
              </select>

              <input
                name="date"
                type="date"
                min={todayDhaka()}
                defaultValue={date}
                aria-label={t.dateLabel}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            </div>

            <button
              type="submit"
              className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
            >
              {t.searchBtn}
            </button>
          </form>
        </section>

        {error && (
          <section className="rounded-xl bg-white p-6">
            <p role="alert" className="text-base font-semibold text-[#D64545]">
              {t.postsError}
            </p>
          </section>
        )}

        {!error && posts.length === 0 && (
          <section className="rounded-xl bg-white p-6">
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
            aria-label="Pagination"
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
