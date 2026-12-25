import { redirect } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import {
  MeTabs,
  type MeBookingRow,
  type MeOfferRow,
  type MePostRow,
} from "./MeTabs";

export default async function MePage() {
  const lang = await getServerLang();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const t = getMessages(lang);
  const [
    { data: myPosts, error: postsErr },
    { data: myOffers, error: offersErr },
    { data: myBookings, error: bookingsErr },
  ] =
    await Promise.all([
      supabase
        .from("posts")
        .select(
          "id, post_type, from_district, to_district, trip_date, min_price, budget, status"
        )
        .eq("author_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("offers")
        .select("id, post_id, price, status, note")
        .eq("sender_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("bookings")
        .select("id, post_id, owner_id, customer_id, trip_date, price, status")
        .or(`owner_id.eq.${user.id},customer_id.eq.${user.id}`)
        .order("created_at", { ascending: false }),
    ]);

  const otherIds = Array.from(
    new Set(
      (myBookings ?? []).map((b) =>
        b.owner_id === user.id ? (b.customer_id as string) : (b.owner_id as string)
      )
    )
  );
  const { data: profiles } =
    otherIds.length > 0
      ? await supabase
          .from("public_profiles")
          .select("id, name")
          .in("id", otherIds)
      : { data: [] };
  const nameMap = new Map((profiles ?? []).map((p) => [p.id, p.name ?? "-"]));

  const posts: MePostRow[] = (myPosts ?? []).map((p) => ({
    id: p.id,
    post_type: p.post_type as "truck" | "load",
    from_district: p.from_district,
    to_district: p.to_district,
    trip_date: p.trip_date,
    amount: p.post_type === "truck" ? p.min_price : p.budget,
    status: p.status,
  }));

  const offers: MeOfferRow[] = (myOffers ?? []).map((o) => ({
    id: o.id,
    post_id: o.post_id,
    price: Number(o.price),
    status: o.status,
    note: o.note,
  }));

  const bookings: MeBookingRow[] = (myBookings ?? []).map((b) => {
    const otherId = b.owner_id === user.id ? b.customer_id : b.owner_id;
    return {
      id: b.id,
      post_id: b.post_id,
      trip_date: b.trip_date,
      price: Number(b.price),
      status: b.status,
      counterpart_name: nameMap.get(otherId) ?? "-",
    };
  });

  const hasError = Boolean(postsErr || offersErr || bookingsErr);

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} />
      <main className="mx-auto max-w-2xl px-4 pb-24 pt-6 sm:py-8">
        {hasError ? (
          <section className="rounded-xl bg-white p-4 sm:p-6">
            <p role="alert" className="text-base font-semibold text-[#D64545]">
              {t.loadErrorText}
            </p>
          </section>
        ) : (
          <MeTabs lang={lang} posts={posts} offers={offers} bookings={bookings} />
        )}
      </main>
    </div>
  );
}
