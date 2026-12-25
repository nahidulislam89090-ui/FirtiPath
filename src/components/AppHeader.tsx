import Link from "next/link";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { LanguageSwitch } from "./LanguageSwitch";

export async function AppHeader({ lang }: { lang: Lang }) {
  const t = getMessages(lang);
  let unreadCount = 0;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      unreadCount = count ?? 0;
    }
  } catch {
    unreadCount = 0;
  }

  return (
    <header className="border-b border-[#12355B]/10 bg-white">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-x-3 px-4 py-1 sm:h-16 sm:flex-nowrap sm:py-0">
        <Link
          href="/"
          className="flex min-h-12 shrink-0 items-center whitespace-nowrap text-lg font-semibold text-[#12355B]"
        >
          {t.appName}
        </Link>

        <div className="shrink-0 sm:order-3">
          <LanguageSwitch lang={lang} label={t.switchLang} />
        </div>

        <nav
          aria-label="Primary"
          className="flex w-full items-center gap-4 border-t border-[#12355B]/10 sm:order-2 sm:w-auto sm:justify-end sm:border-t-0"
        >
          <Link
            href="/me"
            className="flex min-h-12 shrink-0 items-center whitespace-nowrap text-sm font-semibold text-[#1B7F79]"
          >
            {t.meLink}
          </Link>
          <Link
            href="/notifications"
            className="flex min-h-12 shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#1B7F79]"
          >
            <span>{t.notificationsLink}</span>
            {unreadCount > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#F5B800] px-1.5 py-0.5 text-xs font-semibold text-[#0B1F33]">
                {lang === "bn" ? toBanglaDigits(unreadCount) : unreadCount}
              </span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
