import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";

export default async function NotificationsLoading() {
  const lang = await getServerLang();
  const t = getMessages(lang);

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <main className="mx-auto max-w-2xl px-4 py-8">
        <div className="rounded-xl bg-white p-6">
          <p className="text-base text-[#0B1F33]/80">
            {t.notificationsLoading}
          </p>
        </div>
      </main>
    </div>
  );
}
