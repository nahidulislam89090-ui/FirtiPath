"use client";

import { useState } from "react";
import Link from "next/link";
import { formatBdt, formatDateLabel } from "@/lib/dates";
import { getDistrictLabel } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";

export interface MePostRow {
  id: string;
  post_type: "truck" | "load";
  from_district: string;
  to_district: string;
  trip_date: string;
  amount: number | null;
  status: string;
}

export interface MeOfferRow {
  id: string;
  post_id: string;
  price: number;
  status: string;
  note: string | null;
}

export interface MeBookingRow {
  id: string;
  post_id: string;
  trip_date: string;
  price: number;
  status: string;
  counterpart_name: string;
}

function Badge({ status, lang }: { status: string; lang: Lang }) {
  const t = getMessages(lang);
  const labelMap: Record<string, string> = {
    open: lang === "bn" ? "খোলা" : "Open",
    booked: t.statusBooked,
    cancelled: t.statusCancelled,
    pending: t.statusPending,
    accepted: t.statusAccepted,
    rejected: t.statusRejected,
    picked_up: t.statusPickedUp,
    in_transit: t.statusInTransit,
    delivered: t.statusDelivered,
    completed: t.statusCompleted,
  };

  let cls = "bg-[#F5B800] text-[#0B1F33]";
  if (["accepted", "booked", "delivered", "completed", "open"].includes(status)) {
    cls = "bg-[#2E9E5B]/15 text-[#2E9E5B]";
  } else if (["rejected", "cancelled"].includes(status)) {
    cls = "bg-[#D64545]/15 text-[#D64545]";
  }

  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${cls}`}>
      {labelMap[status] ?? status}
    </span>
  );
}

export function MeTabs({
  lang,
  posts,
  offers,
  bookings,
}: {
  lang: Lang;
  posts: MePostRow[];
  offers: MeOfferRow[];
  bookings: MeBookingRow[];
}) {
  const t = getMessages(lang);
  const [tab, setTab] = useState<"posts" | "offers" | "bookings">("posts");

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-white p-6">
        <h1 className="text-xl font-semibold text-[#12355B]">{t.meTitle}</h1>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("posts")}
            className={`min-h-12 rounded-[10px] px-4 text-sm font-semibold ${
              tab === "posts"
                ? "bg-[#12355B] text-white"
                : "border border-[#12355B]/20 bg-white text-[#12355B]"
            }`}
          >
            {t.meTabPosts} ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("offers")}
            className={`min-h-12 rounded-[10px] px-4 text-sm font-semibold ${
              tab === "offers"
                ? "bg-[#12355B] text-white"
                : "border border-[#12355B]/20 bg-white text-[#12355B]"
            }`}
          >
            {t.meTabOffers} ({offers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("bookings")}
            className={`min-h-12 rounded-[10px] px-4 text-sm font-semibold ${
              tab === "bookings"
                ? "bg-[#12355B] text-white"
                : "border border-[#12355B]/20 bg-white text-[#12355B]"
            }`}
          >
            {t.meTabBookings} ({bookings.length})
          </button>
        </div>
      </section>

      {tab === "posts" && (
        <section className="rounded-xl bg-white p-6">
          {posts.length === 0 ? (
            <p className="text-base text-[#0B1F33]/80">{t.meEmptyPosts}</p>
          ) : (
            <div className="space-y-3">
              {posts.map((p) => (
                <Link
                  key={p.id}
                  href={`/posts/${p.id}`}
                  className="block rounded-xl border border-[#12355B]/15 p-4 hover:border-[#12355B]/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-semibold text-[#12355B]">
                      {getDistrictLabel(p.from_district, lang)} →{" "}
                      {getDistrictLabel(p.to_district, lang)}
                    </span>
                    <Badge status={p.status} lang={lang} />
                  </div>
                  <p className="mt-1 text-sm text-[#0B1F33]">
                    {formatDateLabel(p.trip_date, lang)}
                    {p.amount != null ? ` • ${formatBdt(p.amount, lang)}` : ""}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "offers" && (
        <section className="rounded-xl bg-white p-6">
          {offers.length === 0 ? (
            <p className="text-base text-[#0B1F33]/80">{t.meEmptyOffers}</p>
          ) : (
            <div className="space-y-3">
              {offers.map((o) => (
                <Link
                  key={o.id}
                  href={`/posts/${o.post_id}`}
                  className="block rounded-xl border border-[#12355B]/15 p-4 hover:border-[#12355B]/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-semibold text-[#12355B]">
                      {formatBdt(o.price, lang)}
                    </span>
                    <Badge status={o.status} lang={lang} />
                  </div>
                  {o.note && (
                    <p className="mt-1 text-sm text-[#0B1F33]/85">{o.note}</p>
                  )}
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "bookings" && (
        <section className="rounded-xl bg-white p-6">
          {bookings.length === 0 ? (
            <p className="text-base text-[#0B1F33]/80">{t.meEmptyBookings}</p>
          ) : (
            <div className="space-y-3">
              {bookings.map((b) => (
                <Link
                  key={b.id}
                  href={`/bookings/${b.id}`}
                  className="block rounded-xl border border-[#12355B]/15 p-4 hover:border-[#12355B]/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base font-semibold text-[#12355B]">
                      {formatBdt(b.price, lang)}
                    </span>
                    <Badge status={b.status} lang={lang} />
                  </div>
                  <p className="mt-1 text-sm text-[#0B1F33]">
                    {formatDateLabel(b.trip_date, lang)} • {b.counterpart_name}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
