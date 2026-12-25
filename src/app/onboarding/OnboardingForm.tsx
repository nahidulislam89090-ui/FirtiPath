"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DISTRICTS } from "@/lib/districts";
import { getMessages, type Lang } from "@/lib/i18n";
import { getSafeNextPath } from "@/lib/safe-redirect";
import { completeOnboarding } from "./actions";

export function OnboardingForm({
  lang,
  nextPath = "/",
  initialRole,
  initialName,
  initialDistrict,
}: {
  lang: Lang;
  nextPath?: string;
  initialRole: "owner" | "customer" | null;
  initialName: string;
  initialDistrict: string;
}) {
  const t = getMessages(lang);
  const router = useRouter();

  const [role, setRole] = useState<"owner" | "customer" | "">(initialRole ?? "");
  const [name, setName] = useState(initialName);
  const [district, setDistrict] = useState(initialDistrict);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (role !== "owner" && role !== "customer") {
      setError(t.roleRequired);
      return;
    }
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
      fd.set("role", role);
      fd.set("name", name.trim());
      fd.set("district", district);

      const res = await completeOnboarding(fd);
      if (!res.ok) {
        if (res.error === "role") setError(t.roleRequired);
        else if (res.error === "name") setError(t.nameRequired);
        else if (res.error === "district") setError(t.districtRequired);
        else if (res.error === "auth") router.replace("/login");
        else setError(t.saveError);
        return;
      }

      router.replace(getSafeNextPath(nextPath, "/"));
      router.refresh();
    } catch {
      setError(t.saveError);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-xl bg-white p-6">
      <h1 className="text-xl font-semibold text-[#12355B]">
        {t.onboardingTitle}
      </h1>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
        <fieldset disabled={Boolean(initialRole)}>
          <legend className="text-sm font-semibold text-[#0B1F33]">
            {t.roleLabel}
          </legend>
          <p className="mt-1 text-sm text-[#0B1F33]/80">{t.roleNote}</p>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRole("owner")}
              aria-pressed={role === "owner"}
              className={`min-h-[72px] rounded-xl border p-4 text-left ${
                role === "owner"
                  ? "border-[#12355B] bg-[#EEF3F8]"
                  : "border-[#12355B]/20 bg-white"
              }`}
            >
              <span className="block text-base font-semibold text-[#12355B]">
                {t.roleOwner}
              </span>
              <span className="mt-1 block text-sm text-[#0B1F33]">
                {t.roleOwnerDesc}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setRole("customer")}
              aria-pressed={role === "customer"}
              className={`min-h-[72px] rounded-xl border p-4 text-left ${
                role === "customer"
                  ? "border-[#12355B] bg-[#EEF3F8]"
                  : "border-[#12355B]/20 bg-white"
              }`}
            >
              <span className="block text-base font-semibold text-[#12355B]">
                {t.roleCustomer}
              </span>
              <span className="mt-1 block text-sm text-[#0B1F33]">
                {t.roleCustomerDesc}
              </span>
            </button>
          </div>
        </fieldset>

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

        <button
          type="submit"
          disabled={loading}
          className="h-[52px] w-full rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white disabled:opacity-60"
        >
          {loading ? t.saving : t.saveProfile}
        </button>
      </form>
    </section>
  );
}
