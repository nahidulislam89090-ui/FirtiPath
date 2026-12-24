"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center px-4 py-8">
      <h1 className="text-xl font-semibold text-[#D64545]">
        কিছু সমস্যা হয়েছে
      </h1>
      <button
        type="button"
        onClick={reset}
        className="mt-4 min-h-12 rounded-xl bg-[#12355B] px-6 text-sm font-semibold text-white"
      >
        আবার চেষ্টা করুন
      </button>
    </main>
  );
}
