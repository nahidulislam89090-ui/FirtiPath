import { AppHeader } from "@/components/AppHeader";
import type { Lang } from "@/lib/i18n";

export function CenteredPageShell({
  lang,
  minimalHeader = false,
  children,
}: {
  lang: Lang;
  minimalHeader?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#EEF3F8]">
      <AppHeader lang={lang} minimal={minimalHeader} />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pb-24 pt-6 sm:pb-8 md:justify-center md:pb-24">
        {children}
      </main>
    </div>
  );
}
