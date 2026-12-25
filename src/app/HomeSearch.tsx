"use client";

import { useState } from "react";
import Link from "next/link";
import { SwapIcon } from "@/components/Icons";
import { addDays, todayDhaka } from "@/lib/dates";
import { DISTRICTS } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";

export function HomeSearch({ lang }: { lang: Lang }) {
  const t = getMessages(lang);
  const today = todayDhaka();
  const tomorrow = addDays(today, 1);

  const [postType, setPostType] = useState<"truck" | "load">("truck");
  const [fromDistrict, setFromDistrict] = useState("");
  const [toDistrict, setToDistrict] = useState("");
  const [dateMode, setDateMode] = useState<"today" | "tomorrow" | "other">("today");
  const [customDate, setCustomDate] = useState(today);

  const selectedDate =
    dateMode === "today" ? today : dateMode === "tomorrow" ? tomorrow : customDate;

  function handleSwap() {
    setFromDistrict(toDistrict);
    setToDistrict(fromDistrict);
  }

  return (
    <section className="rounded-xl bg-white p-4 sm:p-6">
      <h1 className="text-xl font-semibold text-[#12355B]">
        {t.homeSearchTitle}
      </h1>

      {/* Two large tabs replacing the "All" dropdown */}
      <div
        role="tablist"
        aria-label={t.homeSearchTitle}
        className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-[#EEF3F8] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={postType === "truck"}
          onClick={() => setPostType("truck")}
          className={`min-h-12 rounded-[10px] px-3 text-base font-semibold ${
            postType === "truck"
              ? "bg-[#12355B] text-white"
              : "bg-transparent text-[#12355B]"
          }`}
        >
          {t.tabFindTruck}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={postType === "load"}
          onClick={() => setPostType("load")}
          className={`min-h-12 rounded-[10px] px-3 text-base font-semibold ${
            postType === "load"
              ? "bg-[#12355B] text-white"
              : "bg-transparent text-[#12355B]"
          }`}
        >
          {t.tabFindLoad}
        </button>
      </div>

      <form action="/posts" method="GET" className="mt-4 space-y-4">
        <input type="hidden" name="type" value={postType} />
        <input type="hidden" name="date" value={selectedDate} />

        {/* Connected From & To card with two dots, vertical line, and swap button */}
        <div className="flex items-center gap-2 rounded-xl border border-[#12355B]/20 bg-white px-3 py-2">
          {/* Dots + vertical line */}
          <div className="flex flex-col items-center py-3" aria-hidden="true">
            <span className="h-3 w-3 rounded-full border-2 border-[#12355B] bg-white" />
            <span className="my-1 h-8 w-px bg-[#12355B]/35" />
            <span className="h-3 w-3 rounded-full bg-[#1B7F79]" />
          </div>

          {/* Stacked selects */}
          <div className="min-w-0 flex-1 divide-y divide-[#12355B]/10">
            <div className="py-1">
              <label htmlFor="home_from" className="sr-only">
                {t.fromDistrict}
              </label>
              <select
                id="home_from"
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
              <label htmlFor="home_to" className="sr-only">
                {t.toDistrict}
              </label>
              <select
                id="home_to"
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

          {/* Swap button */}
          <button
            type="button"
            onClick={handleSwap}
            aria-label={t.swapRouteLabel}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#12355B]/15 bg-[#EEF3F8] text-[#12355B]"
          >
            <SwapIcon />
          </button>
        </div>

        {/* Date chips */}
        <div>
          <p className="text-sm font-semibold text-[#0B1F33]">{t.dateLabel}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDateMode("today")}
              aria-pressed={dateMode === "today"}
              className={`min-h-12 rounded-full border px-4 text-sm font-semibold ${
                dateMode === "today"
                  ? "border-[#12355B] bg-[#12355B] text-white"
                  : "border-[#12355B]/20 bg-white text-[#0B1F33]"
              }`}
            >
              {t.dateToday}
            </button>
            <button
              type="button"
              onClick={() => setDateMode("tomorrow")}
              aria-pressed={dateMode === "tomorrow"}
              className={`min-h-12 rounded-full border px-4 text-sm font-semibold ${
                dateMode === "tomorrow"
                  ? "border-[#12355B] bg-[#12355B] text-white"
                  : "border-[#12355B]/20 bg-white text-[#0B1F33]"
              }`}
            >
              {t.dateTomorrow}
            </button>
            <button
              type="button"
              onClick={() => setDateMode("other")}
              aria-pressed={dateMode === "other"}
              className={`min-h-12 rounded-full border px-4 text-sm font-semibold ${
                dateMode === "other"
                  ? "border-[#12355B] bg-[#12355B] text-white"
                  : "border-[#12355B]/20 bg-white text-[#0B1F33]"
              }`}
            >
              {t.dateOther}
            </button>
          </div>

          {dateMode === "other" && (
            <div className="mt-3">
              <label htmlFor="home_date" className="sr-only">
                {t.dateLabel}
              </label>
              <input
                id="home_date"
                type="date"
                min={today}
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            </div>
          )}
        </div>

        {/* One large navy primary search button */}
        <button
          type="submit"
          className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
        >
          {t.searchBtn}
        </button>
      </form>

      {/* Post links below search */}
      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#12355B]/10 pt-4 sm:grid-cols-2">
        <Link
          href="/posts/new?type=truck"
          className="flex min-h-12 items-center justify-center rounded-xl border border-[#12355B]/20 bg-white px-4 text-base font-semibold text-[#1B7F79]"
        >
          {t.postTruckBtn}
        </Link>
        <Link
          href="/posts/new?type=load"
          className="flex min-h-12 items-center justify-center rounded-xl border border-[#12355B]/20 bg-white px-4 text-base font-semibold text-[#1B7F79]"
        >
          {t.postLoadBtn}
        </Link>
      </div>
    </section>
  );
}
