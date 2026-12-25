"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DISTRICTS } from "@/lib/districts";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { signOut, updateProfile } from "./actions";

export function ProfileForm({
  lang,
  phone,
  role,
  isBlocked,
  isOwnerVerified,
  initialName,
  initialDistrict,
}: {
  lang: Lang;
  phone: string;
  role: "owner" | "customer" | "admin";
  isBlocked: boolean;
  isOwnerVerified: boolean;
  initialName: string;
  initialDistrict: string;
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [name, setName] = useState(initialName);
  const [district, setDistrict] = useState(initialDistrict);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const roleLabel =
    role === "owner"
      ? t.roleOwner
      : role === "customer"
        ? t.roleCustomer
        : t.roleAdmin;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setSuccess(false);

    if (name.trim().length < 2) {
      setError(t.nameRequired);
      return;
    }
    if (!district) {
      setError(t.districtRequired);
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.set("name", name.trim());
      fd.set("district", district);
      const res = await updateProfile(fd);

      if (!res.ok) {
        if (res.error === "name") setError(t.nameRequired);
        else if (res.error === "district") setError(t.districtRequired);
        else if (res.error === "auth") router.replace("/login");
        else setError(t.saveError);
        return;
      }

      setSuccess(true);
      router.refresh();
    } catch {
      setError(t.saveError);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    await signOut();
  }

  return (
    <section className="rounded-xl bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-[#12355B]">
          {t.profileTitle}
        </h1>
        {role === "admin" && !isBlocked && (
          <Link
            href="/admin"
            className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
          >
            {t.adminPanelLink}
          </Link>
        )}
      </div>

      {isBlocked && (
        <p className="mt-4 rounded-[10px] bg-[#D64545]/10 px-4 py-3 text-sm font-semibold text-[#D64545]">
          {t.blockedNotice}
        </p>
      )}

      <dl className="mt-5 grid grid-cols-1 gap-3 border-b border-[#12355B]/10 pb-5">
        <div>
          <dt className="text-sm text-[#0B1F33]/75">{t.phoneReadonly}</dt>
          <dd className="text-base font-semibold text-[#0B1F33]">
            {lang === "bn" ? toBanglaDigits(phone) : phone}
          </dd>
        </div>

        <div>
          <dt className="text-sm text-[#0B1F33]/75">{t.roleReadonly}</dt>
          <dd className="text-base font-semibold text-[#0B1F33]">{roleLabel}</dd>
        </div>

        <div>
          <dt className="text-sm text-[#0B1F33]/75">{t.statusLabel}</dt>
          {role === "owner" ? (
            <>
              <dd
                className={`mt-1 inline-block rounded-full px-3 py-1 text-sm font-semibold ${
                  isOwnerVerified
                    ? "bg-[#2E9E5B]/15 text-[#2E9E5B]"
                    : "bg-[#F5B800] text-[#0B1F33]"
                }`}
              >
                {isOwnerVerified ? t.statusVerified : t.statusPendingVerify}
              </dd>
              {!isOwnerVerified && (
                <p className="mt-2 text-sm text-[#0B1F33]/80">
                  {t.ownerVerifyHint}
                </p>
              )}
            </>
          ) : (
            <dd className="mt-1 inline-block rounded-full bg-[#2E9E5B]/15 px-3 py-1 text-sm font-semibold text-[#2E9E5B]">
              {t.statusActive}
            </dd>
          )}
        </div>
      </dl>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div>
          <label
            htmlFor="name"
            className="block text-sm font-semibold text-[#0B1F33]"
          >
            {t.nameLabel}
          </label>
          <input
            id="name"
            name="name"
            type="text"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.namePlaceholder}
            className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="district"
            className="block text-sm font-semibold text-[#0B1F33]"
          >
            {t.districtLabel}
          </label>
          <select
            id="district"
            name="district"
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="mt-2 h-12 w-full rounded-[10px] border border-[#12355B]/25 bg-white px-4 text-base text-[#0B1F33] focus:border-[#12355B] focus:outline-none"
          >
            <option value="">{t.districtPlaceholder}</option>
            {DISTRICTS.map((d) => (
              <option key={d.code} value={d.code}>
                {lang === "bn" ? d.bn : d.en}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <p role="alert" className="text-sm font-semibold text-[#D64545]">
            {error}
          </p>
        )}

        {success && (
          <p role="status" className="text-sm font-semibold text-[#2E9E5B]">
            {t.profileUpdated}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
        >
          {loading ? t.saving : t.updateProfile}
        </button>
      </form>

      <div className="mt-6 flex flex-wrap gap-6 border-t border-[#12355B]/10 pt-3">
        <Link
          href="/terms"
          className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
        >
          {t.termsLink}
        </Link>
        <Link
          href="/privacy"
          className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
        >
          {t.privacyLink}
        </Link>
      </div>

      <div className="mt-2 border-t border-[#12355B]/10 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="min-h-12 w-full rounded-xl border border-[#D64545]/40 bg-white px-6 text-base font-semibold text-[#D64545] disabled:opacity-60"
        >
          {loggingOut ? t.loggingOut : t.logout}
        </button>
      </div>
    </section>
  );
}
