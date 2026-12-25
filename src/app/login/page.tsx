import { redirect } from "next/navigation";
import { CenteredPageShell } from "@/components/CenteredPageShell";
import { getServerLang } from "@/lib/i18n-server";
import { getSafeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const lang = await getServerLang();
  const params = await searchParams;
  const rawNext = typeof params.next === "string" ? params.next : null;
  const nextPath = getSafeNextPath(rawNext, "/");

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
      redirect(nextPath);
    }
    redirect(
      nextPath !== "/"
        ? `/onboarding?next=${encodeURIComponent(nextPath)}`
        : "/onboarding"
    );
  }

  return (
    <CenteredPageShell lang={lang} minimalHeader>
      <LoginForm lang={lang} nextPath={nextPath} />
    </CenteredPageShell>
  );
}
