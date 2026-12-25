import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { toBanglaDigits } from "@/lib/digits";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";

export default async function PrivacyPage() {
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
          heading: "১. আমরা কী তথ্য সংগ্রহ করি",
          body: "ফিরতি পথ শুধু অ্যাপ চালানোর জন্য প্রয়োজনীয় তথ্য সংগ্রহ করে: মোবাইল নম্বর, নাম, জেলা, অ্যাকাউন্টের ধরন (ট্রাক মালিক বা মালের মালিক), ট্রাকের তথ্য (ধরন, বডি, নম্বর প্লেট, ধারণক্ষমতা, ছবি), যাচাইয়ের কাগজপত্র (NID, ড্রাইভিং লাইসেন্স, রেজিস্ট্রেশন ও ফিটনেস সার্টিফিকেট), পোস্ট ও অফারের তথ্য, বুকিংয়ের ঠিকানা ও যোগাযোগের তথ্য এবং রেটিং ও মন্তব্য।",
        },
        {
          heading: "২. কেন এই তথ্য ব্যবহার করা হয়",
          body: "OTP দিয়ে লগইন নিশ্চিত করতে, ট্রাক মালিক ও ট্রাক যাচাই করতে, একই রুট ও তারিখে ট্রাক ও মাল মেলাতে, বুকিং পরিচালনা করতে, ইন-অ্যাপ নোটিফিকেশন পাঠাতে এবং নিয়ম ভাঙা অ্যাকাউন্ট বন্ধ করতে এই তথ্য ব্যবহার করা হয়।",
        },
        {
          heading: "৩. কে কোন তথ্য দেখতে পায়",
          body: "লগইন ছাড়া কেউ কোনো তথ্য দেখতে পায় না। পোস্টে শুধু রুট, তারিখ, ভাড়া, ট্রাক বা মালের ধরন, ওজন ও মন্তব্য দেখা যায়। লগইন করা ব্যবহারকারীরা দৃশ্যমান পোস্টে ট্রাকের ছবি দেখতে পান। অফারে আসা ব্যক্তির নাম, জেলা ও রেটিং শুধু পোস্টের লেখক দেখতে পান। মোবাইল নম্বর এবং মাল তোলা ও নামানোর ঠিকানা ও যোগাযোগ শুধু বুকিং গ্রহণ হওয়ার পর সংশ্লিষ্ট দুই পক্ষ দেখতে পান। NID, লাইসেন্স, রেজিস্ট্রেশন ও ফিটনেস কাগজ শুধু মালিক নিজে দেখতে পান। অ্যাডমিন যেকোনো সময় সকল ব্যবহারকারীর নাম, ফোন নম্বর এবং কাগজপত্র দেখতে পারেন।",
        },
        {
          heading: "৪. তথ্য কোথায় সংরক্ষিত থাকে",
          body: "সকল তথ্য ও ফাইল Supabase (PostgreSQL ডাটাবেস এবং প্রাইভেট ফাইল স্টোরেজ)-এ সংরক্ষিত থাকে। সার্ভারের দেশ/অঞ্চল এবং সংরক্ষণের মেয়াদ: [TO CONFIRM]।",
        },
        {
          heading: "৫. তথ্য মুছে ফেলার অনুরোধ",
          body: `আপনার অ্যাকাউন্ট বা তথ্য মুছে ফেলতে চাইলে আমাদের সাপোর্ট নম্বরে যোগাযোগ করুন: ${displayPhone}। অনুরোধ যাচাই ও তথ্য মুছে ফেলার সময়সীমা: [TO CONFIRM]।`,
        },
        {
          heading: "৬. পরিচালনাকারী ও যোগাযোগ",
          body: `পরিচালনাকারী প্রতিষ্ঠানের নাম ও ঠিকানা: [TO CONFIRM]। সাপোর্ট ফোন: ${displayPhone}।`,
        },
      ]
    : [
        {
          heading: "1. Data we collect",
          body: "Firti Path collects only what is needed to run the service: mobile number, name, district, account role (truck owner or load owner), truck details (type, body, plate number, capacity, photo), verification documents (NID, driving license, registration, and fitness certificate), post and offer details, booking pickup/drop addresses and contacts, and ratings/comments.",
        },
        {
          heading: "2. Why we use this data",
          body: "We use this data to verify phone OTP logins, verify truck owners and vehicles, match trucks and loads by route and date, manage bookings, deliver in-app notifications, and block accounts that break the rules.",
        },
        {
          heading: "3. Who can see your data",
          body: "Signed-out visitors cannot view any data. Posts show only route, date, price, truck or cargo type, weight, and note. Signed-in users can see truck photos on visible posts. Post authors see an offer sender's name, district, and rating. Phone numbers and pickup/drop addresses and contacts are visible only to the two booking parties after acceptance. NID, license, registration, and fitness files are private to the owner. Admins can see every user's name, phone number, and documents at any time.",
        },
        {
          heading: "4. Where your data is stored",
          body: "All data and uploaded files are stored on Supabase (PostgreSQL database and private file storage). Hosting region and retention period: [TO CONFIRM].",
        },
        {
          heading: "5. Requesting deletion",
          body: `To request deletion of your account or data, contact our support number: ${displayPhone}. Verification and deletion timeline: [TO CONFIRM].`,
        },
        {
          heading: "6. Operator and contact",
          body: `Operator name and address: [TO CONFIRM]. Support phone: ${displayPhone}.`,
        },
      ];

  return (
    <div className="min-h-dvh bg-[#EEF3F8]">
      <AppHeader lang={lang} minimal={!user} />
      <main className="mx-auto max-w-2xl space-y-4 px-4 pb-24 pt-6 sm:py-8">
        <section className="rounded-xl bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-semibold text-[#12355B]">
              {t.privacyLink}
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
              href="/terms"
              className="flex min-h-12 items-center text-sm font-semibold text-[#1B7F79]"
            >
              {t.termsLink}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
