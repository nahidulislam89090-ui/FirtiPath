"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LANG_COOKIE, type Lang } from "@/lib/i18n";

export function LanguageSwitch({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function toggle() {
    const next: Lang = lang === "bn" ? "en" : "bn";
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={isPending}
      className="min-h-12 whitespace-nowrap rounded-xl border border-[#12355B]/20 bg-white px-3 text-sm font-semibold text-[#1B7F79] disabled:opacity-60 sm:px-4"
    >
      {label}
    </button>
  );
}
