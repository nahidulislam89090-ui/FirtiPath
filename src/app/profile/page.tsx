import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./ProfileForm";

export default async function ProfilePage() {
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
    .select("phone, role, name, district, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.role || !profile?.name || !profile?.district) {
    redirect("/onboarding");
  }

  return (
    <div className="min-h-screen bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <ProfileForm
          lang={lang}
          phone={profile.phone}
          role={profile.role as "owner" | "customer" | "admin"}
          isBlocked={Boolean(profile.is_blocked)}
          initialName={profile.name}
          initialDistrict={profile.district}
        />
      </main>
    </div>
  );
}
