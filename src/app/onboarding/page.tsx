import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./OnboardingForm";

export default async function OnboardingPage() {
  const lang = await getServerLang();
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
    redirect("/profile");
  }

  const initialRole =
    profile?.role === "owner" || profile?.role === "customer"
      ? profile.role
      : null;

  return (
    <div className="min-h-screen bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <OnboardingForm
          lang={lang}
          initialRole={initialRole}
          initialName={profile?.name ?? ""}
          initialDistrict={profile?.district ?? ""}
        />
      </main>
    </div>
  );
}
