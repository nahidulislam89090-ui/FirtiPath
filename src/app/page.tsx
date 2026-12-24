import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const lang = await getServerLang();
  const t = getMessages(lang);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="min-h-screen bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <section className="rounded-xl bg-white p-6">
          <h1 className="text-2xl font-semibold text-[#12355B]">
            {t.homeTitle}
          </h1>
          <p className="mt-2 text-base text-[#0B1F33]">{t.homeDesc}</p>
          <div className="mt-6">
            <Link
              href={user ? "/profile" : "/login"}
              className="flex h-[52px] w-full items-center justify-center rounded-xl bg-[#12355B] px-6 text-base font-semibold text-white"
            >
              {user ? t.homeProfileCta : t.homeLoginCta}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
