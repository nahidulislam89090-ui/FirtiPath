"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { normalizeBdPhone } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { saveBookingDetails } from "./actions";

export function BookingDetailsForm({
  lang,
  bookingId,
  initialPickupAddress,
  initialDropAddress,
  initialPickupContactName,
  initialPickupContactPhone,
  initialDropContactName,
  initialDropContactPhone,
}: {
  lang: Lang;
  bookingId: string;
  initialPickupAddress: string;
  initialDropAddress: string;
  initialPickupContactName: string;
  initialPickupContactPhone: string;
  initialDropContactName: string;
  initialDropContactPhone: string;
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [pickupAddress, setPickupAddress] = useState(initialPickupAddress);
  const [dropAddress, setDropAddress] = useState(initialDropAddress);
  const [pickupContactName, setPickupContactName] = useState(initialPickupContactName);
  const [pickupContactPhone, setPickupContactPhone] = useState(initialPickupContactPhone);
  const [dropContactName, setDropContactName] = useState(initialDropContactName);
  const [dropContactPhone, setDropContactPhone] = useState(initialDropContactPhone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSaved(false);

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

    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("pickup_address", pickupAddress.trim());
      fd.set("drop_address", dropAddress.trim());
      fd.set("pickup_contact_name", pName);
      fd.set("pickup_contact_phone", pPhone);
      fd.set("drop_contact_name", dName);
      fd.set("drop_contact_phone", dPhone);

      const res = await saveBookingDetails(bookingId, fd);
      if (!res.ok) {
        if (res.error === "addresses_required") setError(t.addressesRequiredErr);
        else if (res.error === "contact_name") setError(t.contactNameInvalid);
        else if (res.error === "contact_phone") setError(t.contactPhoneInvalid);
        else setError(t.saveError);
        return;
      }
      setSaved(true);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4 border-t border-[#12355B]/10 pt-4" noValidate>
      <h3 className="text-base font-semibold text-[#12355B]">
        {t.addDetailsTitle}
      </h3>

      <div>
        <label htmlFor="bk_pickup_addr" className="block text-sm font-semibold text-[#0B1F33]">
          {t.pickupAddressLabel}
        </label>
        <input
          id="bk_pickup_addr"
          type="text"
          value={pickupAddress}
          onChange={(e) => setPickupAddress(e.target.value)}
          className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="bk_pickup_contact_name" className="block text-sm font-semibold text-[#0B1F33]">
            {t.pickupContactNameLabel}
          </label>
          <input
            id="bk_pickup_contact_name"
            type="text"
            maxLength={60}
            value={pickupContactName}
            onChange={(e) => setPickupContactName(e.target.value)}
            className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
          />
        </div>
        <div>
          <label htmlFor="bk_pickup_contact_phone" className="block text-sm font-semibold text-[#0B1F33]">
            {t.pickupContactPhoneLabel}
          </label>
          <input
            id="bk_pickup_contact_phone"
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
        <label htmlFor="bk_drop_addr" className="block text-sm font-semibold text-[#0B1F33]">
          {t.dropAddressLabel}
        </label>
        <input
          id="bk_drop_addr"
          type="text"
          value={dropAddress}
          onChange={(e) => setDropAddress(e.target.value)}
          className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="bk_drop_contact_name" className="block text-sm font-semibold text-[#0B1F33]">
            {t.dropContactNameLabel}
          </label>
          <input
            id="bk_drop_contact_name"
            type="text"
            maxLength={60}
            value={dropContactName}
            onChange={(e) => setDropContactName(e.target.value)}
            className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
          />
        </div>
        <div>
          <label htmlFor="bk_drop_contact_phone" className="block text-sm font-semibold text-[#0B1F33]">
            {t.dropContactPhoneLabel}
          </label>
          <input
            id="bk_drop_contact_phone"
            type="tel"
            inputMode="tel"
            placeholder={t.phoneHint}
            value={dropContactPhone}
            onChange={(e) => setDropContactPhone(e.target.value)}
            className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-[#D64545]">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm font-semibold text-[#2E9E5B]">
          {t.detailsSaved}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
      >
        {busy ? t.saving : t.saveDetailsBtn}
      </button>
    </form>
  );
}
