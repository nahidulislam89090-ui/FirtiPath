"use client";

import Link from "next/link";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <header className="border-b border-[#12355B]/10 bg-white">
        <div className="mx-auto flex h-16 max-w-2xl items-center px-4">
          <Link href="/" className="text-lg font-semibold text-[#12355B]">
            ফিরতি পথ
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
        <section className="rounded-xl bg-white p-4 sm:p-6">
          <h1 className="text-xl font-semibold text-[#D64545]">
            কিছু সমস্যা হয়েছে
          </h1>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={reset}
              className="h-[52px] flex-1 rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
            >
              আবার চেষ্টা করুন
            </button>
            <Link
              href="/"
              className="flex min-h-12 items-center justify-center rounded-xl border border-[#12355B]/25 bg-white px-6 text-base font-semibold text-[#1B7F79]"
            >
              হোমে ফিরুন
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
