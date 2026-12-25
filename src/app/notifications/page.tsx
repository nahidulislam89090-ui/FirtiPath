import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import {
  NotificationsList,
  type NotificationItem,
} from "./NotificationsList";

export default async function NotificationsPage() {
  const lang = await getServerLang();
  const t = getMessages(lang);
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, type, title, body, entity_type, entity_id, is_read, created_at"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:py-8">
        {error ? (
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <p role="alert" className="text-base font-semibold text-[#D64545]">
              {t.notificationsError}
            </p>
          </section>
        ) : (
          <NotificationsList
            lang={lang}
            items={(data ?? []) as NotificationItem[]}
          />
        )}
      </main>
    </div>
  );
}
