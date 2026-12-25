import { CenteredPageShell } from "@/components/CenteredPageShell";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { HomeSearch } from "./HomeSearch";

export default async function HomePage() {
  const lang = await getServerLang();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let role: "owner" | "customer" | "admin" | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (
      profile?.role === "owner" ||
      profile?.role === "customer" ||
      profile?.role === "admin"
    ) {
      role = profile.role;
    }
  }

  return (
    <CenteredPageShell lang={lang}>
      <HomeSearch lang={lang} role={role} />
    </CenteredPageShell>
  );
}
