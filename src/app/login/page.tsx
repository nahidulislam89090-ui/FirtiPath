import Link from "next/link";
import { redirect } from "next/navigation";
import { CenteredPageShell } from "@/components/CenteredPageShell";
import { getMessages } from "@/lib/i18n";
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
  const t = getMessages(lang);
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
      <nav
        aria-label={`${t.termsLink}, ${t.privacyLink}`}
        className="mt-4 flex flex-wrap items-center justify-center gap-6"
      >
        <Link
          href="/terms"
          className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
        >
          {t.termsLink}
        </Link>
        <Link
          href="/privacy"
          className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
        >
          {t.privacyLink}
        </Link>
      </nav>
    </CenteredPageShell>
  );
}
