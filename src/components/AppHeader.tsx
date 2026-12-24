import Link from "next/link";
import { getMessages, type Lang } from "@/lib/i18n";
import { LanguageSwitch } from "./LanguageSwitch";

export function AppHeader({ lang }: { lang: Lang }) {
  const t = getMessages(lang);
  return (
    <header className="border-b border-[#12355B]/10 bg-white">
      <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4">
        <Link href="/" className="text-lg font-semibold text-[#12355B]">
          {t.appName}
        </Link>
        <LanguageSwitch lang={lang} label={t.switchLang} />
      </div>
    </header>
  );
}
