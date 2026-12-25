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
    <div className="space-y-4 sm:space-y-6">
      <section className="rounded-xl bg-white p-4 sm:p-6">
        <h1 className="text-xl font-semibold text-[#12355B]">{t.meTitle}</h1>

        <div
          role="tablist"
          aria-label={t.meTitle}
          className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#EEF3F8] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "posts"}
            onClick={() => setTab("posts")}
            className={`min-h-12 rounded-[10px] px-2 text-sm font-semibold ${
              tab === "posts"
                ? "bg-[#12355B] text-white"
                : "bg-transparent text-[#12355B]"
            }`}
          >
            {t.meTabPosts} ({posts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "offers"}
            onClick={() => setTab("offers")}
            className={`min-h-12 rounded-[10px] px-2 text-sm font-semibold ${
              tab === "offers"
                ? "bg-[#12355B] text-white"
                : "bg-transparent text-[#12355B]"
            }`}
          >
            {t.meTabOffers} ({offers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "bookings"}
            onClick={() => setTab("bookings")}
            className={`min-h-12 rounded-[10px] px-2 text-sm font-semibold ${
              tab === "bookings"
                ? "bg-[#12355B] text-white"
                : "bg-transparent text-[#12355B]"
            }`}
          >
            {t.meTabBookings} ({bookings.length})
          </button>
        </div>
      </section>

      {tab === "posts" && (
        <section className="rounded-xl bg-white p-4 sm:p-6">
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
                    <Badge status={p.status} lang={lang} />
                    {p.amount != null && (
                      <span className="text-base font-semibold text-[#12355B]">
                        {formatBdt(p.amount, lang)}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex items-stretch gap-3">
                    <div className="flex flex-col items-center py-1" aria-hidden="true">
                      <span className="h-2.5 w-2.5 rounded-full border-2 border-[#12355B] bg-white" />
                      <span className="my-1 w-px flex-1 bg-[#12355B]/35" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#1B7F79]" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-base font-semibold text-[#0B1F33]">
                        {getDistrictLabel(p.from_district, lang)}
                      </p>
                      <p className="text-base font-semibold text-[#0B1F33]">
                        {getDistrictLabel(p.to_district, lang)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 border-t border-[#12355B]/10 pt-2 text-sm text-[#0B1F33]/80">
                    {formatDateLabel(p.trip_date, lang)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "offers" && (
        <section className="rounded-xl bg-white p-4 sm:p-6">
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
                    <span className="text-lg font-semibold text-[#12355B]">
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
        <section className="rounded-xl bg-white p-4 sm:p-6">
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
                    <span className="text-lg font-semibold text-[#12355B]">
                      {formatBdt(b.price, lang)}
                    </span>
                    <Badge status={b.status} lang={lang} />
                  </div>
                  <p className="mt-1 text-sm text-[#0B1F33]/85">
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
