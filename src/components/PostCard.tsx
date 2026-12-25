import Link from "next/link";
import { getCargoTypeLabel, getTruckTypeLabel } from "@/lib/constants";
import { formatBdt, formatDateLabel, formatTimeShort } from "@/lib/dates";
import { toBanglaDigits } from "@/lib/digits";
import { getDistrictLabel } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";

export interface PublicPostRow {
  id: string;
  post_type: "truck" | "load";
  from_district: string;
  to_district: string;
  trip_date: string;
  trip_time: string | null;
  min_price: number | null;
  is_return_trip: boolean;
  cargo_type: string | null;
  weight_tons: number | null;
  budget: number | null;
  note: string | null;
  status: string;
  created_at: string;
  truck_type: string | null;
  body_type: string | null;
  capacity_tons: number | null;
  photo_path: string | null;
}

export function PostCard({
  post,
  lang,
  photoUrl,
}: {
  post: PublicPostRow;
  lang: Lang;
  photoUrl?: string | null;
}) {
  const t = getMessages(lang);
  const from = getDistrictLabel(post.from_district, lang);
  const to = getDistrictLabel(post.to_district, lang);
  const dateText = formatDateLabel(post.trip_date, lang);
  const timeText = formatTimeShort(post.trip_time, lang);
  const amount = post.post_type === "truck" ? post.min_price : post.budget;

  return (
    <Link
      href={`/posts/${post.id}`}
      className="block rounded-xl border border-[#12355B]/15 bg-white p-4 hover:border-[#12355B]/40"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-block rounded-full bg-[#EEF3F8] px-3 py-1 text-xs font-semibold text-[#12355B]">
            {post.post_type === "truck" ? t.postTypeTruck : t.postTypeLoad}
          </span>
          {post.post_type === "truck" && post.is_return_trip && (
            <span className="inline-block rounded-full bg-[#F5B800] px-3 py-1 text-xs font-semibold text-[#0B1F33]">
              {t.returnTripBadge}
            </span>
          )}
        </div>
        {amount != null && (
          <span className="text-lg font-semibold text-[#12355B]">
            {formatBdt(amount, lang)}
          </span>
        )}
      </div>

      {/* Ride-hailing style vertical route */}
      <div className="mt-3 flex items-stretch gap-3">
        <div className="flex flex-col items-center py-1" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#12355B] bg-white" />
          <span className="my-1 w-px flex-1 bg-[#12355B]/35" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#1B7F79]" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-base font-semibold leading-snug text-[#0B1F33]">
            {from}
          </p>
          <p className="text-base font-semibold leading-snug text-[#0B1F33]">
            {to}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#12355B]/10 pt-3">
        <div className="min-w-0">
          <p className="text-base font-semibold text-[#0B1F33]">
            {dateText}
            {timeText ? ` • ${timeText}` : ""}
          </p>
          <p className="mt-0.5 text-sm text-[#0B1F33]/80">
            {post.post_type === "truck" ? (
              <>
                {post.truck_type ? getTruckTypeLabel(post.truck_type, lang) : ""}
                {post.body_type
                  ? ` • ${post.body_type === "covered" ? t.bodyCovered : t.bodyOpen}`
                  : ""}
                {post.capacity_tons != null
                  ? ` • ${lang === "bn" ? toBanglaDigits(post.capacity_tons) : post.capacity_tons} ${lang === "bn" ? "টন" : "ton"}`
                  : ""}
              </>
            ) : (
              <>
                {post.cargo_type ? getCargoTypeLabel(post.cargo_type, lang) : ""}
                {post.weight_tons != null
                  ? ` • ${lang === "bn" ? toBanglaDigits(post.weight_tons) : post.weight_tons} ${lang === "bn" ? "টন" : "ton"}`
                  : ""}
              </>
            )}
          </p>
        </div>
        {photoUrl && (
          <img
            src={photoUrl}
            alt=""
            className="h-14 w-14 shrink-0 rounded-[10px] object-cover"
          />
        )}
      </div>
    </Link>
  );
}
