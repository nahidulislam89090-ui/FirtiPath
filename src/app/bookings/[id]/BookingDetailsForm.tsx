"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getMessages, type Lang } from "@/lib/i18n";
import { saveBookingDetails } from "./actions";

export function BookingDetailsForm({
  lang,
  bookingId,
  initialPickupAddress,
  initialDropAddress,
  initialPickupContact,
  initialDropContact,
}: {
  lang: Lang;
  bookingId: string;
  initialPickupAddress: string;
  initialDropAddress: string;
  initialPickupContact: string;
  initialDropContact: string;
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [pickupAddress, setPickupAddress] = useState(initialPickupAddress);
  const [dropAddress, setDropAddress] = useState(initialDropAddress);
  const [pickupContact, setPickupContact] = useState(initialPickupContact);
  const [dropContact, setDropContact] = useState(initialDropContact);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setSaved(false);

    if (
      !pickupAddress.trim() ||
      !dropAddress.trim() ||
      !pickupContact.trim() ||
      !dropContact.trim()
    ) {
      setError(t.addressesRequiredErr);
      return;
    }

    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("pickup_address", pickupAddress.trim());
      fd.set("drop_address", dropAddress.trim());
      fd.set("pickup_contact", pickupContact.trim());
      fd.set("drop_contact", dropContact.trim());

      const res = await saveBookingDetails(bookingId, fd);
      if (!res.ok) {
        setError(
          res.error === "addresses_required"
            ? t.addressesRequiredErr
            : t.saveError
        );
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

      <div>
        <label htmlFor="bk_pickup_contact" className="block text-sm font-semibold text-[#0B1F33]">
          {t.pickupContactLabel}
        </label>
        <input
          id="bk_pickup_contact"
          type="text"
          value={pickupContact}
          onChange={(e) => setPickupContact(e.target.value)}
          className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
        />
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

      <div>
        <label htmlFor="bk_drop_contact" className="block text-sm font-semibold text-[#0B1F33]">
          {t.dropContactLabel}
        </label>
        <input
          id="bk_drop_contact"
          type="text"
          value={dropContact}
          onChange={(e) => setDropContact(e.target.value)}
          className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
        />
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
