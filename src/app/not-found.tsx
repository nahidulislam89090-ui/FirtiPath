import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";

export default async function NotFoundPage() {
  const lang = await getServerLang();
  const t = getMessages(lang);

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
        <section className="rounded-xl bg-white p-4 sm:p-6">
          <h1 className="text-xl font-semibold text-[#12355B]">
            {lang === "bn" ? "পৃষ্ঠাটি পাওয়া যায়নি" : "Page not found"}
          </h1>
          <Link
            href="/"
            className="mt-4 flex h-[52px] w-full items-center justify-center rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
          >
            {t.backToHome}
          </Link>
        </section>
      </main>
    </div>
  );
}
