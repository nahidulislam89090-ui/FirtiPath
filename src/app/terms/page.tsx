import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";

export default async function TermsPage() {
  const lang = await getServerLang();
  const t = getMessages(lang);
  const supportPhone = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isBn = lang === "bn";
  const displayPhone = supportPhone
    ? isBn
      ? toBanglaDigits(supportPhone)
      : supportPhone
    : "[TO CONFIRM]";

  const sections = isBn
    ? [
        {
          heading: "১. ফিরতি পথ কী করে",
          body: "ফিরতি পথ শুধু একটি অনলাইন মাধ্যম যা ট্রাক মালিক এবং মালের মালিককে একই রুট ও তারিখে একে অপরের সাথে যুক্ত করে। ফিরতি পথ নিজে কোনো ট্রাক চালায় না, মাল বহন করে না, বা কোনো পরিবহন চুক্তির পক্ষ নয়।",
        },
        {
          heading: "২. অ্যাকাউন্ট ও ব্যবহারের নিয়ম",
          body: "একটি মোবাইল নম্বর দিয়ে শুধু একটি অ্যাকাউন্ট (ট্রাক মালিক অথবা মালের মালিক) খোলা যাবে। অ্যাকাউন্ট খোলার পর ভূমিকা বদলানো যাবে না। ভুল তথ্য দিলে, পোস্ট বা অফারে ফোন নম্বর দিলে, বা নিয়ম ভাঙলে অ্যাডমিন অ্যাকাউন্ট ব্লক করতে পারেন।",
        },
        {
          heading: "৩. যাচাইকরণ",
          body: "ট্রাক মালিকদের পোস্ট বা অফার করার আগে একটি ট্রাক, তার রেজিস্ট্রেশন ও ফিটনেস, এবং মালিকের NID ও ড্রাইভিং লাইসেন্স অ্যাডমিন দ্বারা অনুমোদিত হতে হবে। এই যাচাইকরণ শুধু জমা দেওয়া কাগজ দেখে করা হয়; এটি কোনো গ্যারান্টি নয়। [TO CONFIRM]",
        },
        {
          heading: "৪. ভাড়া ও লেনদেন",
          body: "সকল ভাড়ার লেনদেন ডেলিভারির সময় সরাসরি নগদ টাকায় দুই পক্ষের মধ্যে হবে। ফিরতি পথ অনলাইনে কোনো টাকা গ্রহণ করে না বা রাখে না।",
        },
        {
          heading: "৫. মালের দায়িত্ব",
          body: "মালের নিরাপত্তা, ওজন, প্যাকেজিং, সময়মতো তোলা ও পৌঁছে দেওয়া এবং যেকোনো ক্ষয়ক্ষতির সম্পূর্ণ দায়িত্ব ট্রাক মালিক ও মালের মালিকের। ফিরতি পথ কোনো ক্ষতি, দেরি বা বিরোধের জন্য দায়ী থাকবে না। [TO CONFIRM]",
        },
        {
          heading: "৬. বুকিং বাতিল ও সম্পন্ন হওয়া",
          body: "মাল তোলার আগে যেকোনো পক্ষ কারণ দেখিয়ে বুকিং বাতিল করতে পারবেন। মাল পৌঁছে যাওয়ার পর মালের মালিক নিশ্চিত করবেন, অথবা ২৪ ঘণ্টা পর বুকিং নিজে থেকেই সম্পন্ন হবে।",
        },
        {
          heading: "৭. পরিচালনাকারী ও যোগাযোগ",
          body: `পরিচালনাকারী প্রতিষ্ঠানের নাম ও ঠিকানা: [TO CONFIRM]। সহায়তা ফোন নম্বর: ${displayPhone}। প্রযোজ্য আইন ও বিরোধ নিষ্পত্তির স্থান: [TO CONFIRM]।`,
        },
      ]
    : [
        {
          heading: "1. What Firti Path does",
          body: "Firti Path is only an online platform that connects truck owners and load owners on the same route and date. Firti Path does not operate trucks, carry cargo, or become a party to any transport agreement.",
        },
        {
          heading: "2. Accounts and conduct",
          body: "One mobile number may hold only one role (truck owner or load owner). The role cannot be changed once selected. An admin may block an account for false information, sharing phone numbers in public notes, or violating these terms.",
        },
        {
          heading: "3. Verification",
          body: "Before publishing posts or sending offers, a truck owner must have an approved truck, its approved registration and fitness documents, and approved NID and driving license. Verification is based only on submitted documents and is not a guarantee. [TO CONFIRM]",
        },
        {
          heading: "4. Payment",
          body: "All payments are made directly in cash on delivery between the two parties. Firti Path does not collect, hold, or process online payments.",
        },
        {
          heading: "5. Responsibility for cargo",
          body: "The truck owner and load owner are solely responsible for cargo safety, weight, packaging, pickup, delivery, and any loss or damage. Firti Path is not liable for loss, delay, or disputes. [TO CONFIRM]",
        },
        {
          heading: "6. Cancellation and completion",
          body: "Either party may cancel a booking before pickup with a reason. After delivery is marked, the load owner confirms receipt, or the booking completes automatically after 24 hours.",
        },
        {
          heading: "7. Operator and contact",
          body: `Operator name and address: [TO CONFIRM]. Support phone number: ${displayPhone}. Governing law and jurisdiction: [TO CONFIRM].`,
        },
      ];

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} minimal={!user} />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pb-24 pt-6 sm:py-8">
        <section className="rounded-xl bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-semibold text-[#12355B]">
              {t.termsLink}
            </h1>
            <Link
              href={user ? "/profile" : "/login"}
              className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {user ? t.backToProfile : t.backToLogin}
            </Link>
          </div>

          <p className="mt-2 text-sm text-[#0B1F33]/75">
            {isBn ? "সর্বশেষ আপডেট: ২৫ ডিসেম্বর ২০২৬" : "Last updated: 25 December 2026"}
          </p>

          <div className="mt-5 space-y-5">
            {sections.map((s) => (
              <div key={s.heading}>
                <h2 className="text-base font-semibold text-[#12355B]">
                  {s.heading}
                </h2>
                <p className="mt-1 text-base leading-relaxed text-[#0B1F33]">
                  {s.body}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t border-[#12355B]/10 pt-4">
            <Link
              href="/privacy"
              className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {t.privacyLink}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
