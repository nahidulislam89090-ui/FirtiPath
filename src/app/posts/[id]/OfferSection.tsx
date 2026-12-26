"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CARGO_TYPES, getCargoTypeLabel, getTruckTypeLabel } from "@/lib/constants";
import { containsPhoneNumber, formatBdt } from "@/lib/dates";
import { normalizeBdPhone, toAsciiDigits, toBanglaDigits } from "@/lib/digits";
import { getDistrictLabel } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";
import { acceptOffer, cancelOffer, rejectOffer, submitOffer } from "./offer-actions";

export interface IncomingOfferItem {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_district: string;
  sender_rating: number;
  sender_rating_count: number;
  price: number;
  cargo_type: string | null;
  weight_tons: number | null;
  note: string | null;
  status: "pending" | "accepted" | "rejected" | "cancelled";
}

export interface MyOfferItem {
  id: string;
  price: number;
  status: "pending" | "accepted" | "rejected" | "cancelled";
  note: string | null;
}

export interface VerifiedVehicleChoice {
  id: string;
  truck_type: string;
  plate_number: string;
  capacity_tons: number;
}

function OfferStatusBadge({
  status,
  lang,
}: {
  status: "pending" | "accepted" | "rejected" | "cancelled";
  lang: Lang;
}) {
  const t = getMessages(lang);
  if (status === "accepted") {
    return (
      <span className="inline-block rounded-full bg-[#2E9E5B]/15 px-3 py-1 text-xs font-semibold text-[#2E9E5B]">
        {t.statusAccepted}
      </span>
    );
  }
  if (status === "rejected" || status === "cancelled") {
    return (
      <span className="inline-block rounded-full bg-[#D64545]/15 px-3 py-1 text-xs font-semibold text-[#D64545]">
        {status === "rejected" ? t.statusOfferRejected : t.statusCancelled}
      </span>
    );
  }
  return (
    <span className="inline-block rounded-full bg-[#F5B800] px-3 py-1 text-xs font-semibold text-[#0B1F33]">
      {t.statusPending}
    </span>
  );
}

export function OfferSection({
  lang,
  postId,
  postType,
  postMinPrice,
  truckCapacity,
  loadWeight,
  isAuthor,
  canOffer,
  incomingOffers,
  myLatestOffer,
  verifiedVehicles,
}: {
  lang: Lang;
  postId: string;
  postType: "truck" | "load";
  postMinPrice: number | null;
  truckCapacity: number | null;
  loadWeight: number | null;
  isAuthor: boolean;
  canOffer: boolean;
  incomingOffers: IncomingOfferItem[];
  myLatestOffer: MyOfferItem | null;
  verifiedVehicles: VerifiedVehicleChoice[];
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [price, setPrice] = useState(postMinPrice ? String(postMinPrice) : "");
  const [cargoType, setCargoType] = useState("");
  const [weightTons, setWeightTons] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropAddress, setDropAddress] = useState("");
  const [pickupContactName, setPickupContactName] = useState("");
  const [pickupContactPhone, setPickupContactPhone] = useState("");
  const [dropContactName, setDropContactName] = useState("");
  const [dropContactPhone, setDropContactPhone] = useState("");
  const [vehicleId, setVehicleId] = useState(verifiedVehicles[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmitOffer(e: React.FormEvent) {
    e.preventDefault();
    if (busyKey) return;
    setError(null);
    setSuccess(null);

    const p = Number(toAsciiDigits(price).replace(/,/g, "").trim());
    if (!Number.isInteger(p) || p < 500 || p > 500000) {
      setError(t.priceRangeError);
      return;
    }
    if (postType === "truck" && postMinPrice && p < postMinPrice) {
      setError(t.offerMinPriceErr);
      return;
    }
    if (note && containsPhoneNumber(note)) {
      setError(t.notePhoneForbidden);
      return;
    }

    const fd = new FormData();
    fd.set("post_id", postId);
    fd.set("post_type", postType);
    fd.set("price", String(p));
    fd.set("note", note.trim());

    if (postType === "truck") {
      if (!cargoType) {
        setError(t.cargoTypePlaceholder);
        return;
      }
      const w = Number(toAsciiDigits(weightTons).trim());
      if (!Number.isFinite(w) || w < 0.5 || w > 40) {
        setError(t.weightRangeError);
        return;
      }
      if (truckCapacity && w > truckCapacity) {
        setError(t.offerCapacityErr);
        return;
      }
      const pName = pickupContactName.trim();
      const dName = dropContactName.trim();
      if (!pickupAddress.trim() || !dropAddress.trim() || !pName || !dName) {
        setError(t.addressesRequiredErr);
        return;
      }
      if (pName.length < 2 || pName.length > 60 || dName.length < 2 || dName.length > 60) {
        setError(t.contactNameInvalid);
        return;
      }
      const pPhone = normalizeBdPhone(pickupContactPhone);
      const dPhone = normalizeBdPhone(dropContactPhone);
      if (!pPhone || !dPhone) {
        setError(t.contactPhoneInvalid);
        return;
      }
      fd.set("cargo_type", cargoType);
      fd.set("weight_tons", String(w));
      fd.set("pickup_address", pickupAddress.trim());
      fd.set("drop_address", dropAddress.trim());
      fd.set("pickup_contact_name", pName);
      fd.set("pickup_contact_phone", pPhone);
      fd.set("drop_contact_name", dName);
      fd.set("drop_contact_phone", dPhone);
    } else {
      if (!vehicleId) {
        setError(t.noVerifiedTrucksWarn);
        return;
      }
      fd.set("vehicle_id", vehicleId);
    }

    setBusyKey("submit");
    try {
      const res = await submitOffer(fd);
      if (!res.ok) {
        if (res.error === "below_min") setError(t.offerMinPriceErr);
        else if (res.error === "capacity") setError(t.offerCapacityErr);
        else if (res.error === "note_phone") setError(t.notePhoneForbidden);
        else if (res.error === "already_pending") setError(t.offerAlreadyPending);
        else if (res.error === "post_closed") setError(t.offerPostClosed);
        else if (res.error === "addresses_required") setError(t.addressesRequiredErr);
        else if (res.error === "contact_name") setError(t.contactNameInvalid);
        else if (res.error === "contact_phone") setError(t.contactPhoneInvalid);
        else if (res.error === "unverified") setError(t.noVerifiedTrucksWarn);
        else if (res.error === "auth") router.replace("/login");
        else setError(t.saveError);
        return;
      }
      setSuccess(t.offerSent);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCancelOffer(offerId: string) {
    if (busyKey) return;
    setError(null);
    setBusyKey(`cancel:${offerId}`);
    try {
      const res = await cancelOffer(offerId, postId);
      if (!res.ok) {
        setError(t.saveError);
        return;
      }
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAccept(offerId: string) {
    if (busyKey) return;
    setError(null);
    setBusyKey(`accept:${offerId}`);
    try {
      const res = await acceptOffer(offerId, postId);
      if (!res.ok || !res.bookingId) {
        if (res.error === "truck_busy") setError(t.offerTruckBusy);
        else if (res.error === "post_closed") setError(t.offerPostClosed);
        else setError(t.saveError);
        return;
      }
      router.push(`/bookings/${res.bookingId}`);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReject(offerId: string) {
    if (busyKey) return;
    setError(null);
    setBusyKey(`reject:${offerId}`);
    try {
      const res = await rejectOffer(offerId, postId);
      if (!res.ok) {
        setError(t.saveError);
        return;
      }
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  // Author view: incoming offers (NO phones or exact addresses before acceptance)
  if (isAuthor) {
    return (
      <section className="rounded-xl bg-white p-6">
        <h2 className="text-lg font-semibold text-[#12355B]">
          {t.incomingOffersTitle} ({incomingOffers.length})
        </h2>

        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-[#D64545]">
            {error}
          </p>
        )}

        {incomingOffers.length === 0 ? (
          <p className="mt-3 text-base text-[#0B1F33]/80">{t.noOffersYet}</p>
        ) : (
          <div className="mt-4 space-y-3">
            {incomingOffers.map((o) => {
              const busy =
                busyKey === `accept:${o.id}` || busyKey === `reject:${o.id}`;
              return (
                <div
                  key={o.id}
                  className="rounded-xl border border-[#12355B]/15 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-[#12355B]">
                        {o.sender_name}
                      </span>
                      <OfferStatusBadge status={o.status} lang={lang} />
                    </div>
                    <span className="text-lg font-semibold text-[#12355B]">
                      {formatBdt(o.price, lang)}
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-[#0B1F33]/80">
                    {o.sender_district
                      ? getDistrictLabel(o.sender_district, lang)
                      : ""}
                    {o.sender_rating_count > 0
                      ? ` • ${t.ratingLabel}: ${lang === "bn" ? toBanglaDigits(o.sender_rating) : o.sender_rating} (${lang === "bn" ? toBanglaDigits(o.sender_rating_count) : o.sender_rating_count})`
                      : ""}
                  </p>

                  {(o.cargo_type || o.weight_tons) && (
                    <p className="mt-1 text-sm text-[#0B1F33]">
                      {o.cargo_type ? getCargoTypeLabel(o.cargo_type, lang) : ""}
                      {o.weight_tons != null
                        ? ` • ${lang === "bn" ? toBanglaDigits(o.weight_tons) : o.weight_tons} ${t.unitTon}`
                        : ""}
                    </p>
                  )}

                  {o.note && (
                    <p className="mt-1 text-sm text-[#0B1F33]/90">{o.note}</p>
                  )}

                  {o.status === "pending" && (
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={busy || Boolean(busyKey)}
                        onClick={() => handleAccept(o.id)}
                        className="min-h-12 flex-1 rounded-[10px] bg-[#12355B] px-4 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {busyKey === `accept:${o.id}`
                          ? t.saving
                          : t.acceptOfferBtn}
                      </button>
                      <button
                        type="button"
                        disabled={busy || Boolean(busyKey)}
                        onClick={() => handleReject(o.id)}
                        className="min-h-12 flex-1 rounded-[10px] border border-[#D64545] bg-white px-4 text-sm font-semibold text-[#D64545] disabled:opacity-60"
                      >
                        {t.rejectOfferBtn}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  // Sender has an existing pending offer
  if (myLatestOffer && myLatestOffer.status === "pending") {
    return (
      <section className="rounded-xl bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#12355B]">
            {t.yourOfferTitle}
          </h2>
          <OfferStatusBadge status={myLatestOffer.status} lang={lang} />
        </div>
        <p className="mt-2 text-lg font-semibold text-[#0B1F33]">
          {formatBdt(myLatestOffer.price, lang)}
        </p>
        {myLatestOffer.note && (
          <p className="mt-1 text-sm text-[#0B1F33]/85">{myLatestOffer.note}</p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold text-[#D64545]">
            {error}
          </p>
        )}
        <button
          type="button"
          disabled={Boolean(busyKey)}
          onClick={() => handleCancelOffer(myLatestOffer.id)}
          className="mt-4 min-h-12 w-full rounded-xl border border-[#D64545]/40 bg-white px-4 text-sm font-semibold text-[#D64545] disabled:opacity-60"
        >
          {t.cancelOfferBtn}
        </button>
      </section>
    );
  }

  if (!canOffer) {
    return null;
  }

  // Owner needs at least one verified truck with enough capacity
  const eligibleVehicles =
    postType === "load"
      ? verifiedVehicles.filter(
          (v) => loadWeight == null || v.capacity_tons >= loadWeight
        )
      : [];

  if (postType === "load" && eligibleVehicles.length === 0) {
    return (
      <section className="rounded-xl bg-white p-6">
        <h2 className="text-lg font-semibold text-[#12355B]">{t.offerTitle}</h2>
        <p className="mt-2 text-base text-[#0B1F33]">
          {verifiedVehicles.length === 0
            ? t.noVerifiedTrucksWarn
            : t.offerCapacityErr}
        </p>
        <Link
          href="/profile"
          className="mt-4 inline-flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
        >
          {t.goToProfile}
        </Link>
      </section>
    );
  }

  return (
    <section className="rounded-xl bg-white p-6">
      <h2 className="text-lg font-semibold text-[#12355B]">{t.offerTitle}</h2>

      {myLatestOffer && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <OfferStatusBadge status={myLatestOffer.status} lang={lang} />
          <span>{formatBdt(myLatestOffer.price, lang)}</span>
        </div>
      )}

      <form onSubmit={handleSubmitOffer} className="mt-4 space-y-4" noValidate>
        {postType === "load" ? (
          <div>
            <label
              htmlFor="offer_vehicle"
              className="block text-sm font-semibold text-[#0B1F33]"
            >
              {t.selectVehicleLabel}
            </label>
            <select
              id="offer_vehicle"
              value={vehicleId || eligibleVehicles[0]?.id || ""}
              onChange={(e) => setVehicleId(e.target.value)}
              className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
            >
              {eligibleVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {getTruckTypeLabel(v.truck_type, lang)} • {v.plate_number} (
                  {lang === "bn"
                    ? toBanglaDigits(v.capacity_tons)
                    : v.capacity_tons}{" "}
                  {t.unitTon})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="offer_cargo"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.cargoTypeLabel}
                </label>
                <select
                  id="offer_cargo"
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
              <div>
                <label
                  htmlFor="offer_weight"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.weightLabel}
                </label>
                <input
                  id="offer_weight"
                  type="text"
                  inputMode="decimal"
                  value={weightTons}
                  onChange={(e) => setWeightTons(e.target.value)}
                  placeholder="5"
                  className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="pickup_address"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.pickupAddressLabel}
              </label>
              <input
                id="pickup_address"
                type="text"
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pickup_contact_name"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.pickupContactNameLabel}
                </label>
                <input
                  id="pickup_contact_name"
                  type="text"
                  maxLength={60}
                  value={pickupContactName}
                  onChange={(e) => setPickupContactName(e.target.value)}
                  className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>
              <div>
                <label
                  htmlFor="pickup_contact_phone"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.pickupContactPhoneLabel}
                </label>
                <input
                  id="pickup_contact_phone"
                  type="tel"
                  inputMode="tel"
                  placeholder={t.phoneHint}
                  value={pickupContactPhone}
                  onChange={(e) => setPickupContactPhone(e.target.value)}
                  className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="drop_address"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.dropAddressLabel}
              </label>
              <input
                id="drop_address"
                type="text"
                value={dropAddress}
                onChange={(e) => setDropAddress(e.target.value)}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="drop_contact_name"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.dropContactNameLabel}
                </label>
                <input
                  id="drop_contact_name"
                  type="text"
                  maxLength={60}
                  value={dropContactName}
                  onChange={(e) => setDropContactName(e.target.value)}
                  className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>
              <div>
                <label
                  htmlFor="drop_contact_phone"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.dropContactPhoneLabel}
                </label>
                <input
                  id="drop_contact_phone"
                  type="tel"
                  inputMode="tel"
                  placeholder={t.phoneHint}
                  value={dropContactPhone}
                  onChange={(e) => setDropContactPhone(e.target.value)}
                  className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="offer_price"
            className="block text-sm font-semibold text-[#0B1F33]"
          >
            {t.offerPriceLabel}
          </label>
          <input
            id="offer_price"
            type="text"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder={postMinPrice ? String(postMinPrice) : "10000"}
            className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
          />
        </div>

        <div>
          <label
            htmlFor="offer_note"
            className="block text-sm font-semibold text-[#0B1F33]"
          >
            {t.noteLabel}
          </label>
          <textarea
            id="offer_note"
            rows={2}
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
        {success && (
          <p role="status" className="text-sm font-semibold text-[#2E9E5B]">
            {success}
          </p>
        )}

        <button
          type="submit"
          disabled={Boolean(busyKey)}
          className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
        >
          {busyKey === "submit" ? t.sendingOffer : t.sendOfferBtn}
        </button>
      </form>
    </section>
  );
}
