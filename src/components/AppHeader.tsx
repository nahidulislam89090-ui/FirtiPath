import Link from "next/link";
import { getMessages, type Lang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { BottomNav } from "./BottomNav";
import { DesktopNav } from "./DesktopNav";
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
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:h-16">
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
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:h-16">
          <Link
            href="/"
            className="flex min-h-12 shrink-0 items-center whitespace-nowrap text-lg font-semibold text-[#12355B]"
          >
            {t.appName}
          </Link>

          {isSignedIn && <DesktopNav lang={lang} unreadCount={unreadCount} />}

          <div className="shrink-0">
            <LanguageSwitch lang={lang} label={t.switchLang} />
          </div>
        </div>
      </header>

      {isSignedIn && <BottomNav lang={lang} unreadCount={unreadCount} />}
    </>
  );
}
