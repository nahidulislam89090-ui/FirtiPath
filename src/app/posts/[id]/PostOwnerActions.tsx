"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CARGO_TYPES } from "@/lib/constants";
import { addDays, containsPhoneNumber, todayDhaka } from "@/lib/dates";
import { toAsciiDigits } from "@/lib/digits";
import { DISTRICTS } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";
import { cancelPost, updatePost } from "../actions";

export function PostOwnerActions({
  lang,
  post,
}: {
  lang: Lang;
  post: {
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
  };
}) {
  const t = getMessages(lang);
  const router = useRouter();
  const minDate = todayDhaka();
  const maxDate = addDays(minDate, 30);

  const [editing, setEditing] = useState(false);
  const [fromDistrict, setFromDistrict] = useState(post.from_district);
  const [toDistrict, setToDistrict] = useState(post.to_district);
  const [tripDate, setTripDate] = useState(post.trip_date);
  const [tripTime, setTripTime] = useState(post.trip_time?.slice(0, 5) ?? "");
  const [minPrice, setMinPrice] = useState(post.min_price ? String(post.min_price) : "");
  const [isReturnTrip, setIsReturnTrip] = useState(post.is_return_trip);
  const [cargoType, setCargoType] = useState(post.cargo_type ?? "");
  const [weightTons, setWeightTons] = useState(post.weight_tons ? String(post.weight_tons) : "");
  const [budget, setBudget] = useState(post.budget ? String(post.budget) : "");
  const [note, setNote] = useState(post.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (fromDistrict === toDistrict) {
      setError(t.diffDistrictsError);
      return;
    }
    if (tripDate < minDate || tripDate > maxDate) {
      setError(t.dateRangeError);
      return;
    }
    if (note && containsPhoneNumber(note)) {
      setError(t.notePhoneForbidden);
      return;
    }

    const fd = new FormData();
    fd.set("from_district", fromDistrict);
    fd.set("to_district", toDistrict);
    fd.set("trip_date", tripDate);
    fd.set("note", note.trim());

    if (post.post_type === "truck") {
      const p = Number(toAsciiDigits(minPrice).replace(/,/g, "").trim());
      if (!Number.isInteger(p) || p < 500 || p > 500000) {
        setError(t.priceRangeError);
        return;
      }
      fd.set("trip_time", tripTime);
      fd.set("min_price", String(p));
      fd.set("is_return_trip", isReturnTrip ? "true" : "false");
    } else {
      const w = Number(toAsciiDigits(weightTons).trim());
      if (!Number.isFinite(w) || w < 0.5 || w > 40) {
        setError(t.weightRangeError);
        return;
      }
      const b = Number(toAsciiDigits(budget).replace(/,/g, "").trim());
      if (!Number.isInteger(b) || b < 500 || b > 500000) {
        setError(t.priceRangeError);
        return;
      }
      fd.set("cargo_type", cargoType);
      fd.set("weight_tons", String(w));
      fd.set("budget", String(b));
    }

    setBusy(true);
    try {
      const res = await updatePost(post.id, fd);
      if (!res.ok) {
        if (res.error === "note_phone") setError(t.notePhoneForbidden);
        else setError(t.saveError);
        return;
      }
      setEditing(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await cancelPost(post.id);
      if (!res.ok) {
        setError(t.saveError);
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl bg-white p-6">
      {!editing ? (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="min-h-12 flex-1 rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-sm font-semibold text-[#12355B]"
          >
            {t.editPostBtn}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleCancel}
            className="min-h-12 flex-1 rounded-[10px] border border-[#D64545]/40 bg-white px-4 text-sm font-semibold text-[#D64545] disabled:opacity-60"
          >
            {t.cancelPostBtn}
          </button>
        </div>
      ) : (
        <form onSubmit={handleUpdate} className="space-y-4" noValidate>
          <p className="rounded-[10px] bg-[#F5B800]/25 px-3 py-2 text-sm text-[#0B1F33]">
            {t.editPostWarn}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={fromDistrict}
              onChange={(e) => setFromDistrict(e.target.value)}
              className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
            >
              {DISTRICTS.map((d) => (
                <option key={d.code} value={d.code}>
                  {lang === "bn" ? d.bn : d.en}
                </option>
              ))}
            </select>
            <select
              value={toDistrict}
              onChange={(e) => setToDistrict(e.target.value)}
              className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
            >
              {DISTRICTS.map((d) => (
                <option key={d.code} value={d.code}>
                  {lang === "bn" ? d.bn : d.en}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="date"
              min={minDate}
              max={maxDate}
              value={tripDate}
              onChange={(e) => setTripDate(e.target.value)}
              className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
            />
            {post.post_type === "truck" && (
              <input
                type="time"
                value={tripTime}
                onChange={(e) => setTripTime(e.target.value)}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            )}
          </div>

          {post.post_type === "truck" ? (
            <>
              <input
                type="text"
                inputMode="numeric"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={t.minPriceLabel}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
              <label className="flex min-h-12 items-center gap-3 text-base text-[#0B1F33]">
                <input
                  type="checkbox"
                  checked={isReturnTrip}
                  onChange={(e) => setIsReturnTrip(e.target.checked)}
                  className="h-5 w-5 accent-[#12355B]"
                />
                {t.returnTripCheckbox}
              </label>
            </>
          ) : (
            <>
              <select
                value={cargoType}
                onChange={(e) => setCargoType(e.target.value)}
                className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              >
                {CARGO_TYPES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {lang === "bn" ? c.bn : c.en}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  inputMode="decimal"
                  value={weightTons}
                  onChange={(e) => setWeightTons(e.target.value)}
                  placeholder={t.weightLabel}
                  className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder={t.budgetLabel}
                  className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>
            </>
          )}

          <textarea
            rows={3}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.notePlaceholder}
            className="w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 py-3 text-base text-[#0B1F33]"
          />

          {error && (
            <p role="alert" className="text-sm font-semibold text-[#D64545]">
              {error}
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busy}
              className="h-[52px] flex-1 rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {busy ? t.saving : t.saveChangesBtn}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="h-[52px] rounded-xl border border-[#12355B]/25 bg-white px-5 text-base font-semibold text-[#0B1F33]"
            >
              {t.cancel}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
