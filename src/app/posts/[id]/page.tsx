import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { PostCard, type PublicPostRow } from "@/components/PostCard";
import { getCargoTypeLabel, getTruckTypeLabel } from "@/lib/constants";
import { formatBdt, formatDateLabel, formatTimeShort } from "@/lib/dates";
import { toBanglaDigits } from "@/lib/digits";
import { getDistrictLabel } from "@/lib/districts";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { getPublicPostPhotoUrls } from "@/lib/supabase/public-photos";
import { createClient } from "@/lib/supabase/server";
import { PostOwnerActions } from "./PostOwnerActions";

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lang = await getServerLang();
  const t = getMessages(lang);
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: publicPost }, { data: ownPost }] = await Promise.all([
    supabase.from("public_posts").select("*").eq("id", id).maybeSingle(),
    user
      ? supabase
          .from("posts")
          .select(
            "id, author_id, post_type, from_district, to_district, trip_date, trip_time, min_price, is_return_trip, cargo_type, weight_tons, budget, note, status"
          )
          .eq("id", id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const isAuthor = Boolean(user && ownPost && ownPost.author_id === user.id);

  if (!publicPost && !isAuthor) {
    notFound();
  }

  const displayPost = (publicPost ?? ownPost) as PublicPostRow;
  const isOpenPublic = Boolean(publicPost);

  const { data: matchData } = isOpenPublic
    ? await supabase.rpc("get_post_matches", { p_post_id: id })
    : { data: [] };

  const matches = (matchData ?? []) as PublicPostRow[];

  const photoMap = await getPublicPostPhotoUrls([
    displayPost.post_type === "truck" ? displayPost.photo_path : null,
    ...matches.map((m) => (m.post_type === "truck" ? m.photo_path : null)),
  ]);

  const from = getDistrictLabel(displayPost.from_district, lang);
  const to = getDistrictLabel(displayPost.to_district, lang);
  const dateText = formatDateLabel(displayPost.trip_date, lang);
  const timeText = formatTimeShort(displayPost.trip_time, lang);
  const amount =
    displayPost.post_type === "truck"
      ? displayPost.min_price
      : displayPost.budget;
  const mainPhotoUrl = displayPost.photo_path
    ? photoMap.get(displayPost.photo_path)
    : null;

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
        <section className="rounded-xl bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-block rounded-full bg-[#EEF3F8] px-3 py-1 text-xs font-semibold text-[#12355B]">
                {displayPost.post_type === "truck"
                  ? t.postTypeTruck
                  : t.postTypeLoad}
              </span>
              {displayPost.post_type === "truck" && displayPost.is_return_trip && (
                <span className="inline-block rounded-full bg-[#F5B800] px-3 py-1 text-xs font-semibold text-[#0B1F33]">
                  {t.returnTripBadge}
                </span>
              )}
              {displayPost.status === "cancelled" && (
                <span className="inline-block rounded-full bg-[#D64545]/15 px-3 py-1 text-xs font-semibold text-[#D64545]">
                  {t.statusRejected}
                </span>
              )}
            </div>
            <Link
              href="/posts"
              className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {t.backToPosts}
            </Link>
          </div>

          {displayPost.status === "cancelled" && (
            <p className="mt-3 rounded-[10px] bg-[#D64545]/10 px-4 py-2 text-sm font-semibold text-[#D64545]">
              {t.postCancelled}
            </p>
          )}

          <h1 className="mt-3 text-2xl font-semibold text-[#12355B]">
            {from} → {to}
          </h1>

          <p className="mt-1 text-base text-[#0B1F33]">
            {dateText}
            {timeText ? ` • ${timeText}` : ""}
          </p>

          {amount != null && (
            <p className="mt-2 text-xl font-semibold text-[#12355B]">
              {displayPost.post_type === "truck"
                ? t.minPriceLabel
                : t.budgetLabel}
              : {formatBdt(amount, lang)}
            </p>
          )}

          {mainPhotoUrl && (
            <img
              src={mainPhotoUrl}
              alt=""
              className="mt-4 max-h-64 w-full rounded-xl object-cover"
            />
          )}

          <dl className="mt-4 space-y-2 border-t border-[#12355B]/10 pt-4 text-base">
            {displayPost.post_type === "truck" ? (
              <>
                {displayPost.truck_type && (
                  <div>
                    <dt className="inline font-semibold">{t.truckTypeLabel}: </dt>
                    <dd className="inline">
                      {getTruckTypeLabel(displayPost.truck_type, lang)}
                      {displayPost.body_type
                        ? ` (${displayPost.body_type === "covered" ? t.bodyCovered : t.bodyOpen})`
                        : ""}
                    </dd>
                  </div>
                )}
                {displayPost.capacity_tons != null && (
                  <div>
                    <dt className="inline font-semibold">{t.capacityLabel}: </dt>
                    <dd className="inline">
                      {lang === "bn"
                        ? toBanglaDigits(displayPost.capacity_tons)
                        : displayPost.capacity_tons}{" "}
                      {lang === "bn" ? "টন" : "ton"}
                    </dd>
                  </div>
                )}
              </>
            ) : (
              <>
                {displayPost.cargo_type && (
                  <div>
                    <dt className="inline font-semibold">{t.cargoTypeLabel}: </dt>
                    <dd className="inline">
                      {getCargoTypeLabel(displayPost.cargo_type, lang)}
                    </dd>
                  </div>
                )}
                {displayPost.weight_tons != null && (
                  <div>
                    <dt className="inline font-semibold">{t.weightLabel}: </dt>
                    <dd className="inline">
                      {lang === "bn"
                        ? toBanglaDigits(displayPost.weight_tons)
                        : displayPost.weight_tons}{" "}
                      {lang === "bn" ? "টন" : "ton"}
                    </dd>
                  </div>
                )}
              </>
            )}

            {displayPost.note && (
              <div>
                <dt className="inline font-semibold">{t.noteLabel}: </dt>
                <dd className="inline">{displayPost.note}</dd>
              </div>
            )}
          </dl>
        </section>

        {isAuthor && ownPost && ownPost.status === "open" && (
          <PostOwnerActions lang={lang} post={ownPost} />
        )}

        <section className="rounded-xl bg-white p-6">
          <h2 className="text-lg font-semibold text-[#12355B]">
            {t.matchesTitle} ({matches.length})
          </h2>

          {matches.length === 0 ? (
            <p className="mt-3 text-base text-[#0B1F33]/80">{t.matchesEmpty}</p>
          ) : (
            <div className="mt-4 space-y-3">
              {matches.map((m) => (
                <PostCard
                  key={m.id}
                  post={m}
                  lang={lang}
                  photoUrl={m.photo_path ? photoMap.get(m.photo_path) : null}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
