"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CargoIcon, SwapIcon, TruckIcon } from "@/components/Icons";
import {
  CARGO_TYPES,
  getCargoTypeLabel,
  getTruckTypeLabel,
} from "@/lib/constants";
import {
  addDays,
  containsPhoneNumber,
  formatBdt,
  formatDateLabel,
  formatTimeShort,
  todayDhaka,
} from "@/lib/dates";
import { toAsciiDigits, toBanglaDigits } from "@/lib/digits";
import { DISTRICTS, getDistrictLabel } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";
import { createPost } from "../actions";

export interface VerifiedVehicleOption {
  id: string;
  truck_type: string;
  body_type: string;
  plate_number: string;
  capacity_tons: number;
}

type Step = 1 | 2 | 3;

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
  const tomorrowDate = addDays(minDate, 1);
  const maxDate = addDays(minDate, 30);
  const submittingRef = useRef(false);

  const [step, setStep] = useState<Step>(1);
  const [fromDistrict, setFromDistrict] = useState("Rajshahi");
  const [toDistrict, setToDistrict] = useState("Dhaka");
  const [dateMode, setDateMode] = useState<"today" | "tomorrow" | "other">("today");
  const [customDate, setCustomDate] = useState(minDate);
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

  const tripDate =
    dateMode === "today"
      ? minDate
      : dateMode === "tomorrow"
        ? tomorrowDate
        : customDate;

  const num = (v: number | string) => (lang === "bn" ? toBanglaDigits(v) : String(v));

  if (role === "owner" && verifiedVehicles.length === 0) {
    return (
      <section className="rounded-xl bg-white p-4 sm:p-6">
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

  function handleSwap() {
    setFromDistrict(toDistrict);
    setToDistrict(fromDistrict);
    setError(null);
  }

  function validateStep(target: Step): string | null {
    if (target === 1) {
      if (fromDistrict === toDistrict) {
        return t.diffDistrictsError;
      }
      return null;
    }

    if (target === 2) {
      if (!tripDate || tripDate < minDate || tripDate > maxDate) {
        return t.dateRangeError;
      }
      if (role === "owner") {
        if (!vehicleId) return t.selectVehiclePlaceholder;
      } else {
        if (!cargoType) return t.cargoTypePlaceholder;
        const w = Number(toAsciiDigits(weightTons).trim());
        if (!Number.isFinite(w) || w < 0.5 || w > 40) {
          return t.weightRangeError;
        }
      }
      return null;
    }

    // Step 3
    const rawPrice = role === "owner" ? minPrice : budget;
    const cleaned = toAsciiDigits(rawPrice).replace(/,/g, "").trim();
    const p = Number(cleaned);
    if (!/^\d+$/.test(cleaned) || !Number.isInteger(p) || p < 500 || p > 500000) {
      return t.priceRangeError;
    }
    if (note && containsPhoneNumber(note)) {
      return t.notePhoneForbidden;
    }
    return null;
  }

  function handleNext() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((prev) => (prev < 3 ? ((prev + 1) as Step) : prev));
  }

  function handleBack() {
    setError(null);
    setStep((prev) => (prev > 1 ? ((prev - 1) as Step) : prev));
  }

  function handleFormKeyDown(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key !== "Enter") return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "TEXTAREA" || tag === "BUTTON") return;
    e.preventDefault();
    if (step < 3) {
      handleNext();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }
    if (submittingRef.current || loading) return;
    setError(null);

    const err1 = validateStep(1);
    if (err1) {
      setStep(1);
      setError(err1);
      return;
    }
    const err2 = validateStep(2);
    if (err2) {
      setStep(2);
      setError(err2);
      return;
    }
    const err3 = validateStep(3);
    if (err3) {
      setStep(3);
      setError(err3);
      return;
    }

    const fd = new FormData();
    fd.set("post_type", role === "owner" ? "truck" : "load");
    fd.set("from_district", fromDistrict);
    fd.set("to_district", toDistrict);
    fd.set("trip_date", tripDate);
    fd.set("note", note.trim());

    if (role === "owner") {
      const p = Number(toAsciiDigits(minPrice).replace(/,/g, "").trim());
      fd.set("vehicle_id", vehicleId);
      fd.set("trip_time", tripTime);
      fd.set("min_price", String(p));
      fd.set("is_return_trip", isReturnTrip ? "true" : "false");
    } else {
      const w = Number(toAsciiDigits(weightTons).trim());
      const b = Number(toAsciiDigits(budget).replace(/,/g, "").trim());
      fd.set("cargo_type", cargoType);
      fd.set("weight_tons", String(w));
      fd.set("budget", String(b));
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await createPost(fd);
      if (!res.ok || !res.postId) {
        if (res.error === "diff_districts") {
          setStep(1);
          setError(t.diffDistrictsError);
        } else if (res.error === "date_range") {
          setStep(2);
          setError(t.dateRangeError);
        } else if (res.error === "vehicle") {
          setStep(2);
          setError(t.selectVehiclePlaceholder);
        } else if (res.error === "unverified") {
          setStep(2);
          setError(t.noVerifiedTrucksWarn);
        } else if (res.error === "cargo_type") {
          setStep(2);
          setError(t.cargoTypePlaceholder);
        } else if (res.error === "weight_range") {
          setStep(2);
          setError(t.weightRangeError);
        } else if (res.error === "price_range") {
          setStep(3);
          setError(t.priceRangeError);
        } else if (res.error === "note_phone") {
          setStep(3);
          setError(t.notePhoneForbidden);
        } else if (res.error === "auth") {
          router.replace("/login");
        } else {
          setStep(3);
          setError(t.saveError);
        }
        return;
      }

      router.replace(`/posts/${res.postId}`);
      router.refresh();
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  const stepTitle =
    step === 1
      ? t.stepWhereTitle
      : step === 2
        ? t.stepWhenWhatTitle
        : t.stepHowMuchTitle;

  const selectedVehicle = verifiedVehicles.find((v) => v.id === vehicleId);
  const priceNumber = Number(
    toAsciiDigits(role === "owner" ? minPrice : budget)
      .replace(/,/g, "")
      .trim()
  );
  const pricePreview =
    Number.isInteger(priceNumber) && priceNumber >= 500 && priceNumber <= 500000
      ? formatBdt(priceNumber, lang)
      : "-";

  return (
    <section className="rounded-xl bg-white p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-[#12355B]">
          {role === "owner" ? t.newPostTitleTruck : t.newPostTitleLoad}
        </h1>
        <span className="shrink-0 whitespace-nowrap rounded-full bg-[#EEF3F8] px-3 py-1 text-sm font-semibold text-[#12355B]">
          {t.stepWord} {num(step)}/{num(3)}
        </span>
      </div>

      {/* 3-segment plain progress bar */}
      <div className="mt-3 grid grid-cols-3 gap-2" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <span
            key={n}
            className={`h-1.5 rounded-full ${
              n <= step ? "bg-[#12355B]" : "bg-[#EEF3F8]"
            }`}
          />
        ))}
      </div>

      <h2 className="mt-4 text-lg font-semibold text-[#0B1F33]">{stepTitle}</h2>

      <form
        onSubmit={handleSubmit}
        onKeyDown={handleFormKeyDown}
        className="mt-4 space-y-5"
        noValidate
      >
        {/* STEP 1: Where */}
        {step === 1 && (
          <div className="flex items-center gap-2 rounded-xl border border-[#12355B]/20 bg-white px-3 py-2">
            <div className="flex flex-col items-center py-3" aria-hidden="true">
              <span className="h-3 w-3 rounded-full border-2 border-[#12355B] bg-white" />
              <span className="my-1 h-8 w-px bg-[#12355B]/35" />
              <span className="h-3 w-3 rounded-full bg-[#1B7F79]" />
            </div>

            <div className="min-w-0 flex-1 divide-y divide-[#12355B]/10">
              <div className="py-1">
                <label htmlFor="from_district" className="sr-only">
                  {t.fromDistrict}
                </label>
                <select
                  id="from_district"
                  value={fromDistrict}
                  onChange={(e) => {
                    setFromDistrict(e.target.value);
                    setError(null);
                  }}
                  className="h-12 w-full bg-transparent text-base text-[#0B1F33] focus:outline-none"
                >
                  {DISTRICTS.map((d) => (
                    <option key={d.code} value={d.code}>
                      {t.fromDistrict}: {lang === "bn" ? d.bn : d.en}
                    </option>
                  ))}
                </select>
              </div>

              <div className="py-1">
                <label htmlFor="to_district" className="sr-only">
                  {t.toDistrict}
                </label>
                <select
                  id="to_district"
                  value={toDistrict}
                  onChange={(e) => {
                    setToDistrict(e.target.value);
                    setError(null);
                  }}
                  className="h-12 w-full bg-transparent text-base text-[#0B1F33] focus:outline-none"
                >
                  {DISTRICTS.map((d) => (
                    <option key={d.code} value={d.code}>
                      {t.toDistrict}: {lang === "bn" ? d.bn : d.en}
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
        )}

        {/* STEP 2: When & what */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <p className="text-sm font-semibold text-[#0B1F33]">{t.dateLabel}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(
                  [
                    { mode: "today", label: t.dateToday },
                    { mode: "tomorrow", label: t.dateTomorrow },
                    { mode: "other", label: t.dateOther },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => {
                      setDateMode(item.mode);
                      setError(null);
                    }}
                    aria-pressed={dateMode === item.mode}
                    className={`min-h-12 rounded-full border px-4 text-sm font-semibold ${
                      dateMode === item.mode
                        ? "border-[#12355B] bg-[#12355B] text-white"
                        : "border-[#12355B]/20 bg-white text-[#0B1F33]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {dateMode === "other" && (
                <div className="mt-3">
                  <label htmlFor="trip_date" className="sr-only">
                    {t.dateLabel}
                  </label>
                  <input
                    id="trip_date"
                    type="date"
                    min={minDate}
                    max={maxDate}
                    value={customDate}
                    onChange={(e) => {
                      setCustomDate(e.target.value);
                      setError(null);
                    }}
                    className="h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                  />
                </div>
              )}
            </div>

            {role === "owner" ? (
              <>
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

                <div>
                  <p className="text-sm font-semibold text-[#0B1F33]">
                    {t.selectVehicleLabel}
                  </p>
                  <div className="mt-2 space-y-2">
                    {verifiedVehicles.map((v) => {
                      const active = vehicleId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setVehicleId(v.id);
                            setError(null);
                          }}
                          aria-pressed={active}
                          className={`flex min-h-16 w-full items-center gap-3 rounded-xl border p-4 text-left ${
                            active
                              ? "border-[#12355B] bg-[#EEF3F8]"
                              : "border-[#12355B]/20 bg-white"
                          }`}
                        >
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#12355B]">
                            <TruckIcon />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-base font-semibold text-[#12355B]">
                              {getTruckTypeLabel(v.truck_type, lang)} •{" "}
                              {v.body_type === "covered"
                                ? t.bodyCovered
                                : t.bodyOpen}
                            </span>
                            <span className="mt-0.5 block text-sm text-[#0B1F33]/85">
                              {v.plate_number} • {num(v.capacity_tons)} {t.unitTon}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="text-sm font-semibold text-[#0B1F33]">
                    {t.cargoTypeLabel}
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {CARGO_TYPES.map((c) => {
                      const active = cargoType === c.code;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            setCargoType(c.code);
                            setError(null);
                          }}
                          aria-pressed={active}
                          className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left ${
                            active
                              ? "border-[#12355B] bg-[#EEF3F8] font-semibold text-[#12355B]"
                              : "border-[#12355B]/20 bg-white text-[#0B1F33]"
                          }`}
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center text-[#12355B]">
                            <CargoIcon code={c.code} />
                          </span>
                          <span className="text-base">
                            {lang === "bn" ? c.bn : c.en}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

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
                    onChange={(e) => {
                      setWeightTons(e.target.value);
                      setError(null);
                    }}
                    placeholder="5"
                    className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                  />
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP 3: How much + summary */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <label
                htmlFor={role === "owner" ? "min_price" : "budget"}
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {role === "owner" ? t.minPriceLabel : t.budgetLabel}
              </label>
              <input
                id={role === "owner" ? "min_price" : "budget"}
                type="text"
                inputMode="numeric"
                value={role === "owner" ? minPrice : budget}
                onChange={(e) => {
                  if (role === "owner") setMinPrice(e.target.value);
                  else setBudget(e.target.value);
                  setError(null);
                }}
                placeholder={role === "owner" ? "10000" : "12000"}
                className="mt-2 h-14 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-xl font-semibold text-[#12355B]"
              />
            </div>

            {role === "owner" && (
              <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base text-[#0B1F33]">
                <input
                  type="checkbox"
                  checked={isReturnTrip}
                  onChange={(e) => setIsReturnTrip(e.target.checked)}
                  className="h-5 w-5 accent-[#12355B]"
                />
                {t.returnTripCheckbox}
              </label>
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
                onChange={(e) => {
                  setNote(e.target.value);
                  setError(null);
                }}
                placeholder={t.notePlaceholder}
                className="mt-2 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 py-3 text-base text-[#0B1F33]"
              />
            </div>

            <div className="rounded-xl border border-[#12355B]/15 bg-[#EEF3F8]/60 p-4">
              <h3 className="text-sm font-semibold text-[#12355B]">
                {t.summaryTitle}
              </h3>
              <dl className="mt-2 divide-y divide-[#12355B]/10 text-base">
                <div className="flex flex-wrap justify-between gap-2 py-2">
                  <dt className="text-[#0B1F33]/80">{t.routeLabel}</dt>
                  <dd className="font-semibold text-[#0B1F33]">
                    {getDistrictLabel(fromDistrict, lang)} →{" "}
                    {getDistrictLabel(toDistrict, lang)}
                  </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-2 py-2">
                  <dt className="text-[#0B1F33]/80">{t.dateLabel}</dt>
                  <dd className="font-semibold text-[#0B1F33]">
                    {formatDateLabel(tripDate, lang)}
                    {role === "owner" && tripTime
                      ? ` • ${formatTimeShort(tripTime, lang)}`
                      : ""}
                  </dd>
                </div>
                {role === "owner" ? (
                  <>
                    <div className="flex flex-wrap justify-between gap-2 py-2">
                      <dt className="text-[#0B1F33]/80">
                        {t.selectVehicleLabel}
                      </dt>
                      <dd className="font-semibold text-[#0B1F33]">
                        {selectedVehicle
                          ? `${getTruckTypeLabel(selectedVehicle.truck_type, lang)} • ${num(selectedVehicle.capacity_tons)} ${t.unitTon}`
                          : "-"}
                      </dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 py-2">
                      <dt className="text-[#0B1F33]/80">{t.returnTripBadge}</dt>
                      <dd className="font-semibold text-[#0B1F33]">
                        {isReturnTrip ? t.yesLabel : t.noLabel}
                      </dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap justify-between gap-2 py-2">
                      <dt className="text-[#0B1F33]/80">{t.cargoTypeLabel}</dt>
                      <dd className="font-semibold text-[#0B1F33]">
                        {cargoType ? getCargoTypeLabel(cargoType, lang) : "-"}
                      </dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 py-2">
                      <dt className="text-[#0B1F33]/80">{t.weightLabel}</dt>
                      <dd className="font-semibold text-[#0B1F33]">
                        {weightTons.trim()
                          ? `${num(toAsciiDigits(weightTons).trim())} ${t.unitTon}`
                          : "-"}
                      </dd>
                    </div>
                  </>
                )}
                <div className="flex flex-wrap justify-between gap-2 py-2">
                  <dt className="text-[#0B1F33]/80">
                    {role === "owner" ? t.minPriceLabel : t.budgetLabel}
                  </dt>
                  <dd className="font-semibold text-[#12355B]">
                    {pricePreview}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-[#D64545]">
            {error}
          </p>
        )}

        {/* Navigation buttons */}
        <div className="flex gap-3">
          {step > 1 && (
            <button
              type="button"
              disabled={loading}
              onClick={handleBack}
              className="h-[52px] shrink-0 rounded-xl border border-[#12355B]/25 bg-white px-5 text-base font-semibold text-[#12355B] disabled:opacity-60"
            >
              {t.backBtn}
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="h-[52px] flex-1 rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
            >
              {t.nextBtn}
            </button>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="h-[52px] flex-1 rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {loading ? t.publishing : t.publishPost}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
