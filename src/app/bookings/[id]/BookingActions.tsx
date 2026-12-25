"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { containsPhoneNumber } from "@/lib/dates";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { advanceBookingStatus, cancelBooking, submitRating } from "./actions";

export function BookingActions({
  lang,
  bookingId,
  status,
  isOwner,
  isCustomer,
  isBlocked,
  rateeId,
  supportPhone,
  existingRating,
}: {
  lang: Lang;
  bookingId: string;
  status: string;
  isOwner: boolean;
  isCustomer: boolean;
  isBlocked: boolean;
  rateeId: string;
  supportPhone: string | null;
  existingRating: { stars: number; comment: string | null } | null;
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  const [ratingSuccess, setRatingSuccess] = useState(false);

  const showSupport =
    Boolean(supportPhone && supportPhone.trim()) &&
    ["picked_up", "in_transit", "delivered", "completed"].includes(status);

  let nextStatus: "picked_up" | "in_transit" | "delivered" | "completed" | null = null;
  let nextLabel = "";

  if (!isBlocked) {
    if (isOwner && status === "accepted") {
      nextStatus = "picked_up";
      nextLabel = t.markPickedUpBtn;
    } else if (isOwner && status === "picked_up") {
      nextStatus = "in_transit";
      nextLabel = t.markInTransitBtn;
    } else if (isOwner && status === "in_transit") {
      nextStatus = "delivered";
      nextLabel = t.markDeliveredBtn;
    } else if (isCustomer && status === "delivered") {
      nextStatus = "completed";
      nextLabel = t.confirmReceivedBtn;
    }
  }

  async function handleAdvance() {
    if (!nextStatus || busy) return;
    setError(null);
    setBusy("advance");
    try {
      const res = await advanceBookingStatus(bookingId, nextStatus);
      if (!res.ok) {
        setError(res.error === "blocked" ? t.blockedNotice : t.saveError);
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleCancel(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (cancelReason.trim().length < 3) {
      setError(t.cancelReasonRequired);
      return;
    }
    setBusy("cancel");
    try {
      const res = await cancelBooking(bookingId, cancelReason.trim());
      if (!res.ok) {
        if (res.error === "reason_required") setError(t.cancelReasonRequired);
        else if (res.error === "blocked") setError(t.blockedNotice);
        else setError(t.saveError);
        return;
      }
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function handleRate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setRatingSuccess(false);

    if (comment.trim() && containsPhoneNumber(comment.trim())) {
      setError(t.notePhoneForbidden);
      return;
    }

    setBusy("rate");
    try {
      const res = await submitRating(bookingId, rateeId, stars, comment.trim());
      if (!res.ok) {
        if (res.error === "note_phone") setError(t.notePhoneForbidden);
        else if (res.error === "blocked") setError(t.blockedNotice);
        else setError(t.saveError);
        return;
      }
      setRatingSuccess(true);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      {(nextStatus || showSupport) && (
        <section className="rounded-xl bg-white p-6 space-y-3">
          {error && !["accepted", "completed"].includes(status) && (
            <p role="alert" className="text-sm font-semibold text-[#D64545]">
              {error}
            </p>
          )}

          {nextStatus && (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={handleAdvance}
              className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
            >
              {busy === "advance" ? t.saving : nextLabel}
            </button>
          )}

          {showSupport && supportPhone && (
            <a
              href={`tel:${supportPhone.replace(/[^\d+]/g, "")}`}
              className="flex min-h-12 w-full items-center justify-center rounded-xl border border-[#1B7F79] bg-white px-6 text-base font-semibold text-[#1B7F79]"
            >
              {t.supportCallBtn}: {lang === "bn" ? toBanglaDigits(supportPhone) : supportPhone}
            </a>
          )}
        </section>
      )}

      {!isBlocked && (isOwner || isCustomer) && status === "accepted" && (
        <section className="rounded-xl bg-white p-6">
          <h2 className="text-lg font-semibold text-[#12355B]">
            {t.cancelBookingTitle}
          </h2>
          <form onSubmit={handleCancel} className="mt-3 space-y-3" noValidate>
            <div>
              <label
                htmlFor="cancel_reason"
                className="block text-sm font-semibold text-[#0B1F33]"
              >
                {t.cancelReasonLabel}
              </label>
              <input
                id="cancel_reason"
                type="text"
                maxLength={300}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={t.cancelReasonPlaceholder}
                className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33]"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm font-semibold text-[#D64545]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={Boolean(busy)}
              className="min-h-12 w-full rounded-xl border border-[#D64545] bg-white px-6 text-base font-semibold text-[#D64545] disabled:opacity-60"
            >
              {busy === "cancel" ? t.saving : t.cancelBookingBtn}
            </button>
          </form>
        </section>
      )}

      {(isOwner || isCustomer) && status === "completed" && (
        <section className="rounded-xl bg-white p-6">
          <h2 className="text-lg font-semibold text-[#12355B]">
            {existingRating ? t.yourRatingLabel : t.rateTitle}
          </h2>

          {existingRating ? (
            <div className="mt-3 space-y-1 text-base text-[#0B1F33]">
              <p className="font-semibold">
                {lang === "bn"
                  ? toBanglaDigits(existingRating.stars)
                  : existingRating.stars}{" "}
                / {lang === "bn" ? toBanglaDigits(5) : 5}
              </p>
              {existingRating.comment && <p>{existingRating.comment}</p>}
            </div>
          ) : isBlocked ? (
            <p className="mt-2 text-sm font-semibold text-[#D64545]">
              {t.blockedNotice}
            </p>
          ) : (
            <form onSubmit={handleRate} className="mt-4 space-y-4" noValidate>
              <div>
                <p className="text-sm font-semibold text-[#0B1F33]">
                  {t.rateStarsLabel}
                </p>
                <div className="mt-2 flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setStars(n)}
                      aria-pressed={stars === n}
                      className={`h-12 w-12 rounded-[10px] border text-base font-semibold ${
                        stars === n
                          ? "border-[#12355B] bg-[#12355B] text-white"
                          : "border-[#12355B]/25 bg-white text-[#12355B]"
                      }`}
                    >
                      {lang === "bn" ? toBanglaDigits(n) : n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="rating_comment"
                  className="block text-sm font-semibold text-[#0B1F33]"
                >
                  {t.rateCommentLabel}
                </label>
                <textarea
                  id="rating_comment"
                  rows={2}
                  maxLength={300}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="mt-2 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 py-3 text-base text-[#0B1F33]"
                />
              </div>

              {error && (
                <p role="alert" className="text-sm font-semibold text-[#D64545]">
                  {error}
                </p>
              )}
              {ratingSuccess && (
                <p role="status" className="text-sm font-semibold text-[#2E9E5B]">
                  {t.ratingSaved}
                </p>
              )}

              <button
                type="submit"
                disabled={Boolean(busy)}
                className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
              >
                {busy === "rate" ? t.saving : t.submitRatingBtn}
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
