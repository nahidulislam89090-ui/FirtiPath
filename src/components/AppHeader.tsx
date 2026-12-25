import Link from "next/link";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages, type Lang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "./BottomNav";
import { LanguageSwitch } from "./LanguageSwitch";

export async function AppHeader({
  lang,
  minimal = false,
}: {
  lang: Lang;
  minimal?: boolean;
}) {
  const t = getMessages(lang);

  if (minimal) {
    return (
      <header className="border-b border-[#12355B]/10 bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-4 sm:h-16">
          <span className="flex min-h-12 shrink-0 items-center whitespace-nowrap text-lg font-semibold text-[#12355B]">
            {t.appName}
          </span>
          <LanguageSwitch lang={lang} label={t.switchLang} />
        </div>
      </header>
    );
  }

  let isSignedIn = false;
  let unreadCount = 0;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      isSignedIn = true;
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false);
      unreadCount = count ?? 0;
    }
  } catch {
    isSignedIn = false;
    unreadCount = 0;
  }

  return (
    <>
      <header className="border-b border-[#12355B]/10 bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-4 sm:h-16">
          <Link
            href="/"
            className="flex min-h-12 shrink-0 items-center whitespace-nowrap text-lg font-semibold text-[#12355B]"
          >
            {t.appName}
          </Link>

          <div className="flex items-center gap-2 sm:gap-4">
            {isSignedIn && (
              <nav
                aria-label="Desktop navigation"
                className="hidden items-center gap-4 sm:flex"
              >
                <Link
                  href="/"
                  className="flex min-h-12 shrink-0 items-center whitespace-nowrap text-sm font-semibold text-[#1B7F79]"
                >
                  {t.homeNavLink}
                </Link>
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
                <Link
                  href="/profile"
                  className="flex min-h-12 shrink-0 items-center whitespace-nowrap text-sm font-semibold text-[#1B7F79]"
                >
                  {t.profileNavLink}
                </Link>
              </nav>
            )}

            <LanguageSwitch lang={lang} label={t.switchLang} />
          </div>
        </div>
      </header>

      {isSignedIn && <BottomNav lang={lang} unreadCount={unreadCount} />}
    </>
  );
}
