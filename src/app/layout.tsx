import type { Metadata } from "next";
import { Hind_Siliguri } from "next/font/google";
import { getMessages } from "@/lib/i18n";
import { getServerLang } from "@/lib/i18n-server";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "600"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getServerLang();
  const t = getMessages(lang);
  return {
    title: t.appName,
    description: t.homeDesc,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getServerLang();

  return (
    <html lang={lang} className={hindSiliguri.variable}>
      <body className="min-h-screen bg-[#EEF3F8] font-sans text-base text-[#0B1F33] antialiased">
        {children}
      </body>
    </html>
  );
}
