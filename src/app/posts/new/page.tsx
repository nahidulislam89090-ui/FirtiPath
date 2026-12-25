import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { PostForm, type VerifiedVehicleOption } from "./PostForm";

export default async function NewPostPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const lang = await getServerLang();
  const t = getMessages(lang);
  const params = await searchParams;
  const requestedType = typeof params.type === "string" ? params.type : "";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: me } = await supabase
    .from("users")
    .select("role, is_blocked")
    .eq("id", user.id)
    .maybeSingle();

  if (!me?.role) {
    redirect("/onboarding");
  }

  if (me.is_blocked) {
    return (
      <div className="min-h-dvh bg-[#EEF3F8]">
        <AppHeader lang={lang} />
        <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:py-8">
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <p className="text-base font-semibold text-[#D64545]">
              {t.blockedNotice}
            </p>
            <Link
              href="/profile"
              className="mt-4 inline-flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {t.goToProfile}
            </Link>
          </section>
        </main>
      </div>
    );
  }

  // Enforce role mismatch clearly when clicking wrong Home button
  if (
    (requestedType === "truck" && me.role !== "owner") ||
    (requestedType === "load" && me.role !== "customer") ||
    (me.role !== "owner" && me.role !== "customer")
  ) {
    return (
      <div className="min-h-dvh bg-[#EEF3F8]">
        <AppHeader lang={lang} />
        <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:py-8">
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <p className="text-base text-[#0B1F33]">
              {requestedType === "truck"
                ? t.onlyOwnerCanPostTruck
                : t.onlyCustomerCanPostLoad}
            </p>
            <Link
              href="/posts"
              className="mt-4 inline-flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {t.backToPosts}
            </Link>
          </section>
        </main>
      </div>
    );
  }

  let verifiedVehicles: VerifiedVehicleOption[] = [];
  if (me.role === "owner") {
    const { data: vData } = await supabase
      .from("vehicles")
      .select("id, truck_type, body_type, plate_number, capacity_tons")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });

    const checks = await Promise.all(
      (vData ?? []).map(async (v) => {
        const { data: ok } = await supabase.rpc("is_vehicle_approved_for_owner", {
          p_vehicle_id: v.id,
          p_owner_id: user.id,
        });
        return ok
          ? {
              ...v,
              capacity_tons: Number(v.capacity_tons),
            }
          : null;
      })
    );
    verifiedVehicles = checks.filter(Boolean) as VerifiedVehicleOption[];
  }

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:py-8">
        <PostForm
          lang={lang}
          role={me.role as "owner" | "customer"}
          verifiedVehicles={verifiedVehicles}
        />
      </main>
    </div>
  );
}
