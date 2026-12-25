import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getServerLang } from "@/lib/i18n-server";
import { getSafeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./OnboardingForm";

export default async function OnboardingPage({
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

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role, name, district")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role && profile?.name && profile?.district) {
    redirect(nextPath);
  }

  const initialRole =
    profile?.role === "owner" || profile?.role === "customer"
      ? profile.role
      : null;

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} minimal />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
        <OnboardingForm
          lang={lang}
          nextPath={nextPath}
          initialRole={initialRole}
          initialName={profile?.name ?? ""}
          initialDistrict={profile?.district ?? ""}
        />
      </main>
    </div>
  );
}
