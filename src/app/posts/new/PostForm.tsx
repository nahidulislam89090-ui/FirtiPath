"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CARGO_TYPES, getTruckTypeLabel } from "@/lib/constants";
import { addDays, containsPhoneNumber, todayDhaka } from "@/lib/dates";
import { toAsciiDigits, toBanglaDigits } from "@/lib/digits";
import { DISTRICTS } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";
import { createPost } from "../actions";

export interface VerifiedVehicleOption {
  id: string;
  truck_type: string;
  body_type: string;
  plate_number: string;
  capacity_tons: number;
}

export function PostForm({
  lang,
  role,
  verifiedVehicles,
}: {
  lang: Lang;
  role: "owner" | "customer";
  verifiedVehicles: VerifiedVehicleOption[];
}) {
  const t = getMessages(lang);
  const router = useRouter();
  const minDate = todayDhaka();
  const maxDate = addDays(minDate, 30);

  const [fromDistrict, setFromDistrict] = useState("Rajshahi");
  const [toDistrict, setToDistrict] = useState("Dhaka");
  const [tripDate, setTripDate] = useState(minDate);
  const [tripTime, setTripTime] = useState("");
  const [vehicleId, setVehicleId] = useState(verifiedVehicles[0]?.id ?? "");
  const [minPrice, setMinPrice] = useState("");
  const [isReturnTrip, setIsReturnTrip] = useState(true);
  const [cargoType, setCargoType] = useState("");
  const [weightTons, setWeightTons] = useState("");
  const [budget, setBudget] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (role === "owner" && verifiedVehicles.length === 0) {
    return (
      <section className="rounded-xl bg-white p-6">
        <h1 className="text-xl font-semibold text-[#12355B]">
          {t.newPostTitleTruck}
        </h1>
        <p className="mt-3 text-base text-[#0B1F33]">
          {t.noVerifiedTrucksWarn}
        </p>
        <Link
          href="/profile"
          className="mt-5 flex h-[52px] w-full items-center justify-center rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
        >
          {t.goToProfile}
        </Link>
      </section>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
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
    fd.set("post_type", role === "owner" ? "truck" : "load");
    fd.set("from_district", fromDistrict);
    fd.set("to_district", toDistrict);
    fd.set("trip_date", tripDate);
    fd.set("note", note.trim());

    if (role === "owner") {
      if (!vehicleId) {
        setError(t.selectVehiclePlaceholder);
        return;
      }
      const p = Number(toAsciiDigits(minPrice).replace(/,/g, "").trim());
      if (!Number.isInteger(p) || p < 500 || p > 500000) {
        setError(t.priceRangeError);
        return;
      }
      fd.set("vehicle_id", vehicleId);
      fd.set("trip_time", tripTime);
      fd.set("min_price", String(p));
      fd.set("is_return_trip", isReturnTrip ? "true" : "false");
    } else {
      if (!cargoType) {
        setError(t.cargoTypePlaceholder);
        return;
      }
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

    setLoading(true);
    try {
      const res = await createPost(fd);
      if (!res.ok || !res.postId) {
        if (res.error === "diff_districts") setError(t.diffDistrictsError);
        else if (res.error === "date_range") setError(t.dateRangeError);
        else if (res.error === "price_range") setError(t.priceRangeError);
        else if (res.error === "weight_range") setError(t.weightRangeError);
        else if (res.error === "note_phone") setError(t.notePhoneForbidden);
        else if (res.error === "unverified") setError(t.noVerifiedTrucksWarn);
        else if (res.error === "auth") router.replace("/login");
        else setError(t.saveError);
        return;
      }

      router.replace(`/posts/${res.postId}`);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl bg-white p-6">
      <h1 className="text-xl font-semibold text-[#12355B]">
        {role === "owner" ? t.newPostTitleTruck : t.newPostTitleLoad}
      </h1>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="from_district"
              className="block text-sm font-semibold text-[#0B1F33]"
            >
              {t.fromDistrict}
            </label>
            <select
              id="from_district"
              value={fromDistrict}
              onChange={(e) => setFromDistrict(e.target.value)}
              className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
            >
              {DISTRICTS.map((d) => (
                <option key={d.code} value={d.code}>
                  {lang === "bn" ? d.bn : d.en}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="to_district"
              className="block text-sm font-semibold text-[#0B1F33]"
            >
              {t.toDistrict}
            </label>
            <select
              id="to_district"
              value={toDistrict}
              onChange={(e) => setToDistrict(e.target.value)}
              className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
            >
              {DISTRICTS.map((d) => (
                <option key={d.code} value={d.code}>
                  {lang === "bn" ? d.bn : d.en}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="trip_date"
              className="block text-sm font-semibold text-[#0B1F33]"
            >
              {t.dateLabel}
            </label>
            <input
              id="trip_date"
              type="date"
              min={minDate}
              max={maxDate}
              value={tripDate}
              onChange={(e) => setTripDate(e.target.value)}
              className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
            />
          </div>

          {role === "owner" && (
            <div>
              <label
                htmlFor="trip_time"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.timeLabel}
              </label>
              <input
                id="trip_time"
                type="time"
                value={tripTime}
                onChange={(e) => setTripTime(e.target.value)}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            </div>
          )}
        </div>

        {role === "owner" ? (
          <>
            <div>
              <label
                htmlFor="vehicle_id"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.selectVehicleLabel}
              </label>
              <select
                id="vehicle_id"
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              >
                {verifiedVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {getTruckTypeLabel(v.truck_type, lang)} • {v.plate_number} (
                    {lang === "bn"
                      ? toBanglaDigits(v.capacity_tons)
                      : v.capacity_tons}{" "}
                    {lang === "bn" ? "টন" : "ton"})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="min_price"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.minPriceLabel}
              </label>
              <input
                id="min_price"
                type="text"
                inputMode="numeric"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="10000"
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            </div>

            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base text-[#0B1F33]">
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
            <div>
              <label
                htmlFor="cargo_type"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.cargoTypeLabel}
              </label>
              <select
                id="cargo_type"
                value={cargoType}
                onChange={(e) => setCargoType(e.target.value)}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              >
                <option value="">{t.cargoTypePlaceholder}</option>
                {CARGO_TYPES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {lang === "bn" ? c.bn : c.en}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="weight_tons"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.weightLabel}
                </label>
                <input
                  id="weight_tons"
                  type="text"
                  inputMode="decimal"
                  value={weightTons}
                  onChange={(e) => setWeightTons(e.target.value)}
                  placeholder="5"
                  className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>

              <div>
                <label
                  htmlFor="budget"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.budgetLabel}
                </label>
                <input
                  id="budget"
                  type="text"
                  inputMode="numeric"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="12000"
                  className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="note"
            className="block text-sm font-semibold text-[#0B1F33]"
          >
            {t.noteLabel}
          </label>
          <textarea
            id="note"
            rows={3}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.notePlaceholder}
            className="mt-2 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 py-3 text-base text-[#0B1F33]"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm font-semibold text-[#D64545]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
        >
          {loading ? t.publishing : t.publishPost}
        </button>
      </form>
    </section>
  );
}
