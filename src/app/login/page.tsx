import { redirect } from "next/navigation";
import { CenteredPageShell } from "@/components/CenteredPageShell";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const lang = await getServerLang();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from("users")
      .select("role, name, district")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role && profile?.name && profile?.district) {
      redirect("/profile");
    }
    redirect("/onboarding");
  }

  return (
    <CenteredPageShell lang={lang}>
      <LoginForm lang={lang} />
    </CenteredPageShell>
  );
}
