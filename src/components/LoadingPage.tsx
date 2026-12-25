import { AppHeader } from "@/components/AppHeader";
import type { Lang } from "@/lib/i18n";

export function LoadingPage({ lang, text }: { lang: Lang; text: string }) {
  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:py-8">
        <div className="rounded-xl bg-white p-4 sm:p-6">
          <p className="text-base text-[#0B1F33]/80">{text}</p>
        </div>
      </main>
    </div>
  );
}
