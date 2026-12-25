"use client";

import { useState } from "react";
import Link from "next/link";
import { SwapIcon } from "@/components/Icons";
import { todayDhaka } from "@/lib/dates";
import { DISTRICTS } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";

export function PostsFilters({
  lang,
  role,
  initialFrom,
  initialTo,
  initialDate,
  initialType,
}: {
  lang: Lang;
  role: "owner" | "customer" | "admin" | null;
  initialFrom: string;
  initialTo: string;
  initialDate: string;
  initialType: "" | "truck" | "load";
}) {
  const t = getMessages(lang);
  const [fromDistrict, setFromDistrict] = useState(initialFrom);
  const [toDistrict, setToDistrict] = useState(initialTo);

  function handleSwap() {
    setFromDistrict(toDistrict);
    setToDistrict(fromDistrict);
  }

  const headingText =
    role === "owner"
      ? t.findLoadsBtn
      : role === "customer"
        ? t.findTrucksBtn
        : t.postsTitle;

  const postLinkHref =
    role === "owner"
      ? "/posts/new?type=truck"
      : role === "customer"
        ? "/posts/new?type=load"
        : initialType === "load"
          ? "/posts/new?type=load"
          : "/posts/new?type=truck";

  const postLinkLabel =
    role === "owner"
      ? t.postTruckBtn
      : role === "customer"
        ? t.postLoadBtn
        : initialType === "load"
          ? t.postLoadBtn
          : t.postTruckBtn;

  return (
    <section className="rounded-xl bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-[#12355B]">{headingText}</h1>
        {role !== "admin" && (
          <Link
            href={postLinkHref}
            className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
          >
            {postLinkLabel}
          </Link>
        )}
      </div>

      <form action="/posts" method="GET" className="mt-4 space-y-4">
        {/* Connected From & To card with two dots, vertical line, and swap button */}
        <div className="flex items-center gap-2 rounded-xl border border-[#12355B]/20 bg-white px-3 py-2">
          <div className="flex flex-col items-center py-3" aria-hidden="true">
            <span className="h-3 w-3 rounded-full border-2 border-[#12355B] bg-white" />
            <span className="my-1 h-8 w-px bg-[#12355B]/35" />
            <span className="h-3 w-3 rounded-full bg-[#1B7F79]" />
          </div>

          <div className="min-w-0 flex-1 divide-y divide-[#12355B]/10">
            <div className="py-1">
              <label htmlFor="filter_from" className="sr-only">
                {t.fromDistrict}
              </label>
              <select
                id="filter_from"
                name="from"
                value={fromDistrict}
                onChange={(e) => setFromDistrict(e.target.value)}
                className="h-12 w-full bg-transparent text-base text-[#0B1F33] focus:outline-none"
              >
                <option value="">
                  {t.fromDistrict}: {t.anyDistrict}
                </option>
                {DISTRICTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === "bn" ? d.bn : d.en}
                  </option>
                ))}
              </select>
            </div>

            <div className="py-1">
              <label htmlFor="filter_to" className="sr-only">
                {t.toDistrict}
              </label>
              <select
                id="filter_to"
                name="to"
                value={toDistrict}
                onChange={(e) => setToDistrict(e.target.value)}
                className="h-12 w-full bg-transparent text-base text-[#0B1F33] focus:outline-none"
              >
                <option value="">
                  {t.toDistrict}: {t.anyDistrict}
                </option>
                {DISTRICTS.map((d) => (
                  <option key={d.code} value={d.code}>
                    {lang === "bn" ? d.bn : d.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label={t.swapRouteLabel}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#12355B]/15 bg-[#EEF3F8] text-[#12355B]"
          >
            <SwapIcon />
          </button>
        </div>

        <div>
          <label
            htmlFor="filter_date"
            className="block text-sm font-semibold text-[#0B1F33]"
          >
            {t.dateLabel}
          </label>
          <input
            id="filter_date"
            name="date"
            type="date"
            min={todayDhaka()}
            defaultValue={initialDate}
            className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
          />
        </div>

        {role === "owner" ? (
          <button
            type="submit"
            name="type"
            value="load"
            className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
          >
            {t.findLoadsBtn}
          </button>
        ) : role === "customer" ? (
          <button
            type="submit"
            name="type"
            value="truck"
            className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
          >
            {t.findTrucksBtn}
          </button>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="submit"
              name="type"
              value="truck"
              className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
            >
              {t.findTrucksBtn}
            </button>
            <button
              type="submit"
              name="type"
              value="load"
              className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
            >
              {t.findLoadsBtn}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
