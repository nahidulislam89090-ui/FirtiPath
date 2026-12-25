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
import {
  OfferSection,
  type IncomingOfferItem,
  type MyOfferItem,
  type VerifiedVehicleChoice,
} from "./OfferSection";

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

  const { data: matchData, error: matchErr } = isOpenPublic
    ? await supabase.rpc("get_post_matches", { p_post_id: id })
    : { data: [], error: null };

  const matches = (matchData ?? []) as PublicPostRow[];

  const photoMap = await getPublicPostPhotoUrls([
    displayPost.post_type === "truck" ? displayPost.photo_path : null,
    ...matches.map((m) => (m.post_type === "truck" ? m.photo_path : null)),
  ]);

  // Step 5: Offers data (logged-in users only)
  let incomingOffers: IncomingOfferItem[] = [];
  let myLatestOffer: MyOfferItem | null = null;
  let verifiedVehicles: VerifiedVehicleChoice[] = [];
  let canOffer = false;

  if (user && isAuthor) {
    const { data: rawIncoming } = await supabase
      .from("post_offers")
      .select("id, sender_id, price, cargo_type, weight_tons, note, status")
      .eq("post_id", id)
      .order("created_at", { ascending: false });

    const senderIds = Array.from(
      new Set((rawIncoming ?? []).map((r) => r.sender_id as string))
    );

    const { data: profiles } =
      senderIds.length > 0
        ? await supabase
            .from("public_profiles")
            .select("id, name, district, rating_avg, rating_count")
            .in("id", senderIds)
        : { data: [] };

    const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
    incomingOffers = (rawIncoming ?? []).map((o) => {
      const p = profMap.get(o.sender_id);
      return {
        id: o.id,
        sender_id: o.sender_id,
        sender_name: p?.name ?? "-",
        sender_district: p?.district ?? "",
        sender_rating: Number(p?.rating_avg ?? 0),
        sender_rating_count: Number(p?.rating_count ?? 0),
        price: Number(o.price),
        cargo_type: o.cargo_type,
        weight_tons: o.weight_tons != null ? Number(o.weight_tons) : null,
        note: o.note,
        status: o.status as IncomingOfferItem["status"],
      };
    });
  } else if (user && isOpenPublic) {
    const [{ data: me }, { data: myOffers }] = await Promise.all([
      supabase
        .from("users")
        .select("role, is_blocked")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("offers")
        .select("id, price, status, note")
        .eq("post_id", id)
        .eq("sender_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

    myLatestOffer = myOffers?.[0]
      ? {
          id: myOffers[0].id,
          price: Number(myOffers[0].price),
          status: myOffers[0].status as MyOfferItem["status"],
          note: myOffers[0].note,
        }
      : null;

    if (me && !me.is_blocked) {
      if (displayPost.post_type === "truck" && me.role === "customer") {
        canOffer = true;
      } else if (displayPost.post_type === "load" && me.role === "owner") {
        canOffer = true;
        const { data: vData } = await supabase
          .from("vehicles")
          .select("id, truck_type, plate_number, capacity_tons")
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false });

        const checks = await Promise.all(
          (vData ?? []).map(async (v) => {
            const { data: ok } = await supabase.rpc(
              "is_vehicle_approved_for_owner",
              { p_vehicle_id: v.id, p_owner_id: user.id }
            );
            return ok
              ? {
                  id: v.id,
                  truck_type: v.truck_type,
                  plate_number: v.plate_number,
                  capacity_tons: Number(v.capacity_tons),
                }
              : null;
          })
        );
        verifiedVehicles = checks.filter(Boolean) as VerifiedVehicleChoice[];
      }
    }
  }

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
      <main className="mx-auto max-w-2xl space-y-4 px-4 pb-24 pt-6 sm:space-y-6 sm:py-8">
        <section className="rounded-xl bg-white p-4 sm:p-6">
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
              {displayPost.status === "booked" && (
                <span className="inline-block rounded-full bg-[#2E9E5B]/15 px-3 py-1 text-xs font-semibold text-[#2E9E5B]">
                  {t.statusBooked}
                </span>
              )}
              {displayPost.status === "cancelled" && (
                <span className="inline-block rounded-full bg-[#D64545]/15 px-3 py-1 text-xs font-semibold text-[#D64545]">
                  {t.statusCancelled}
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

          {/* Connected ride-hailing style route */}
          <div className="mt-4 flex items-stretch gap-3 rounded-xl border border-[#12355B]/15 bg-[#EEF3F8]/40 p-4">
            <div className="flex flex-col items-center py-1" aria-hidden="true">
              <span className="h-3 w-3 rounded-full border-2 border-[#12355B] bg-white" />
              <span className="my-1 w-px flex-1 bg-[#12355B]/35" />
              <span className="h-3 w-3 rounded-full bg-[#1B7F79]" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <h1 className="text-lg font-semibold leading-snug text-[#12355B]">
                {from}
              </h1>
              <p className="text-lg font-semibold leading-snug text-[#12355B]">
                {to}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-base font-semibold text-[#0B1F33]">
              {dateText}
              {timeText ? ` • ${timeText}` : ""}
            </p>
            {amount != null && (
              <p className="text-xl font-semibold text-[#12355B]">
                {displayPost.post_type === "truck"
                  ? t.minPriceLabel
                  : t.budgetLabel}
                : {formatBdt(amount, lang)}
              </p>
            )}
          </div>

          {mainPhotoUrl && (
            <img
              src={mainPhotoUrl}
              alt=""
              className="mt-4 max-h-64 w-full rounded-xl object-cover"
            />
          )}

          <dl className="mt-4 divide-y divide-[#12355B]/10 border-t border-[#12355B]/10 text-base">
            {displayPost.post_type === "truck" ? (
              <>
                {displayPost.truck_type && (
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-[#0B1F33]/80">{t.truckTypeLabel}</dt>
                    <dd className="font-semibold text-[#0B1F33]">
                      {getTruckTypeLabel(displayPost.truck_type, lang)}
                      {displayPost.body_type
                        ? ` (${displayPost.body_type === "covered" ? t.bodyCovered : t.bodyOpen})`
                        : ""}
                    </dd>
                  </div>
                )}
                {displayPost.capacity_tons != null && (
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-[#0B1F33]/80">{t.capacityLabel}</dt>
                    <dd className="font-semibold text-[#0B1F33]">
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
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-[#0B1F33]/80">{t.cargoTypeLabel}</dt>
                    <dd className="font-semibold text-[#0B1F33]">
                      {getCargoTypeLabel(displayPost.cargo_type, lang)}
                    </dd>
                  </div>
                )}
                {displayPost.weight_tons != null && (
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-[#0B1F33]/80">{t.weightLabel}</dt>
                    <dd className="font-semibold text-[#0B1F33]">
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
              <div className="py-3">
                <dt className="text-sm font-semibold text-[#0B1F33]/80">
                  {t.noteLabel}
                </dt>
                <dd className="mt-1 text-base text-[#0B1F33]">
                  {displayPost.note}
                </dd>
              </div>
            )}
          </dl>
        </section>

        {isAuthor && ownPost && ownPost.status === "open" && (
          <PostOwnerActions lang={lang} post={ownPost} />
        )}

        {user && (isAuthor || canOffer || myLatestOffer) && (
          <OfferSection
            lang={lang}
            postId={id}
            postType={displayPost.post_type}
            postMinPrice={displayPost.min_price}
            truckCapacity={displayPost.capacity_tons != null ? Number(displayPost.capacity_tons) : null}
            loadWeight={displayPost.weight_tons != null ? Number(displayPost.weight_tons) : null}
            isAuthor={isAuthor}
            canOffer={canOffer}
            incomingOffers={incomingOffers}
            myLatestOffer={myLatestOffer}
            verifiedVehicles={verifiedVehicles}
          />
        )}

        <section className="rounded-xl bg-white p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-[#12355B]">
            {t.matchesTitle} ({matches.length})
          </h2>

          {matchErr ? (
            <p role="alert" className="mt-3 text-base font-semibold text-[#D64545]">
              {t.loadErrorText}
            </p>
          ) : matches.length === 0 ? (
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
