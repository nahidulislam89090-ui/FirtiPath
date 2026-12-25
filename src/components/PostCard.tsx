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

      <h3 className="mt-2 text-lg font-semibold text-[#0B1F33]">
        {from} → {to}
      </h3>

      <p className="mt-1 text-base text-[#0B1F33]">
        {dateText}
        {timeText ? ` • ${timeText}` : ""}
      </p>

      <div className="mt-2 flex items-center gap-3">
        {photoUrl && (
          <img
            src={photoUrl}
            alt=""
            className="h-14 w-14 shrink-0 rounded-[10px] object-cover"
          />
        )}
        <p className="text-sm text-[#0B1F33]/80">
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
    </Link>
  );
}
