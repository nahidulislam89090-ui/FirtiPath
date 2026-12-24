import type { Metadata } from "next";
import { Hind_Siliguri } from "next/font/google";
import { getServerLang } from "@/lib/i18n-server";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "600"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Firti Path",
  description: "Return-trip truck matching marketplace for Bangladesh",
};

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
