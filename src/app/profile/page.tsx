import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./ProfileForm";
import { OwnerSection, type OwnerDocument, type OwnerVehicle } from "./OwnerSection";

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

  const role = profile.role as "owner" | "customer" | "admin";
  let isOwnerVerified = false;
  let vehicles: OwnerVehicle[] = [];
  let documents: OwnerDocument[] = [];

  if (role === "owner") {
    const [{ data: vData }, { data: dData }, { data: verifiedFlag }] =
      await Promise.all([
        supabase
          .from("vehicles")
          .select(
            "id, truck_type, body_type, plate_number, capacity_tons, photo_path, verification_status, rejection_reason"
          )
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("documents")
          .select(
            "id, vehicle_id, doc_type, storage_path, status, rejection_reason"
          )
          .eq("owner_id", user.id)
          .order("created_at", { ascending: true }),
        supabase.rpc("is_owner_verified", { p_owner_id: user.id }),
      ]);

    documents = (dData ?? []) as OwnerDocument[];
    isOwnerVerified = Boolean(verifiedFlag);

    const hasNid = documents.some(
      (d) => d.doc_type === "nid" && d.status === "approved"
    );
    const hasLicense = documents.some(
      (d) => d.doc_type === "license" && d.status === "approved"
    );

    vehicles = (vData ?? []).map((v) => {
      const hasReg = documents.some(
        (d) =>
          d.vehicle_id === v.id &&
          d.doc_type === "registration" &&
          d.status === "approved"
      );
      const hasFit = documents.some(
        (d) =>
          d.vehicle_id === v.id &&
          d.doc_type === "fitness" &&
          d.status === "approved"
      );
      return {
        ...v,
        capacity_tons: Number(v.capacity_tons),
        body_type: v.body_type as "open" | "covered",
        verification_status: v.verification_status as
          | "pending"
          | "approved"
          | "rejected",
        is_fully_verified:
          !profile.is_blocked &&
          v.verification_status === "approved" &&
          hasNid &&
          hasLicense &&
          hasReg &&
          hasFit,
      };
    });
  }

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:py-8">
        <ProfileForm
          lang={lang}
          phone={profile.phone}
          role={role}
          isBlocked={Boolean(profile.is_blocked)}
          isOwnerVerified={isOwnerVerified}
          initialName={profile.name}
          initialDistrict={profile.district}
        />

        {role === "owner" && (
          <OwnerSection
            lang={lang}
            userId={user.id}
            isBlocked={Boolean(profile.is_blocked)}
            vehicles={vehicles}
            documents={documents}
          />
        )}
      </main>
    </div>
  );
}
