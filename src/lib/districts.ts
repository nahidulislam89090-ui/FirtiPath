export interface District {
  code: string;
  bn: string;
  en: string;
}

// Dhaka & Rajshahi first (pilot corridor per PRD.md Section 1)
export const DISTRICTS: District[] = [
  { code: "Dhaka", bn: "ঢাকা", en: "Dhaka" },
  { code: "Rajshahi", bn: "রাজশাহী", en: "Rajshahi" },
  { code: "Bogura", bn: "বগুড়া", en: "Bogura" },
  { code: "Chattogram", bn: "চট্টগ্রাম", en: "Chattogram" },
  { code: "Cumilla", bn: "কুমিল্লা", en: "Cumilla" },
  { code: "Gazipur", bn: "গাজীপুর", en: "Gazipur" },
  { code: "Khulna", bn: "খুলনা", en: "Khulna" },
  { code: "Mymensingh", bn: "ময়মনসিংহ", en: "Mymensingh" },
  { code: "Narayanganj", bn: "নারায়ণগঞ্জ", en: "Narayanganj" },
  { code: "Natore", bn: "নাটোর", en: "Natore" },
  { code: "Pabna", bn: "পাবনা", en: "Pabna" },
  { code: "Rangpur", bn: "রংপুর", en: "Rangpur" },
  { code: "Sirajganj", bn: "সিরাজগঞ্জ", en: "Sirajganj" },
  { code: "Sylhet", bn: "সিলেট", en: "Sylhet" },
  { code: "Tangail", bn: "টাঙ্গাইল", en: "Tangail" },
  { code: "Barishal", bn: "বরিশাল", en: "Barishal" },
  { code: "Chapainawabganj", bn: "চাঁপাইনবাবগঞ্জ", en: "Chapainawabganj" },
  { code: "Dinajpur", bn: "দিনাজপুর", en: "Dinajpur" },
  { code: "Faridpur", bn: "ফরিদপুর", en: "Faridpur" },
  { code: "Feni", bn: "ফেনী", en: "Feni" },
  { code: "Gaibandha", bn: "গাইবান্ধা", en: "Gaibandha" },
  { code: "Jashore", bn: "যশোর", en: "Jashore" },
  { code: "Joypurhat", bn: "জয়পুরহাট", en: "Joypurhat" },
  { code: "Kushtia", bn: "কুষ্টিয়া", en: "Kushtia" },
  { code: "Manikganj", bn: "মানিকগঞ্জ", en: "Manikganj" },
  { code: "Munshiganj", bn: "মুন্সীগঞ্জ", en: "Munshiganj" },
  { code: "Naogaon", bn: "নওগাঁ", en: "Naogaon" },
  { code: "Narsingdi", bn: "নরসিংদী", en: "Narsingdi" },
  { code: "Noakhali", bn: "নোয়াখালী", en: "Noakhali" },
  { code: "Coxs Bazar", bn: "কক্সবাজার", en: "Cox's Bazar" },
  { code: "Bagerhat", bn: "বাগেরহাট", en: "Bagerhat" },
  { code: "Bandarban", bn: "বান্দরবান", en: "Bandarban" },
  { code: "Barguna", bn: "বরগুনা", en: "Barguna" },
  { code: "Bhola", bn: "ভোলা", en: "Bhola" },
  { code: "Brahmanbaria", bn: "ব্রাহ্মণবাড়িয়া", en: "Brahmanbaria" },
  { code: "Chandpur", bn: "চাঁদপুর", en: "Chandpur" },
  { code: "Chuadanga", bn: "চুয়াডাঙ্গা", en: "Chuadanga" },
  { code: "Gopalganj", bn: "গোপালগঞ্জ", en: "Gopalganj" },
  { code: "Habiganj", bn: "হবিগঞ্জ", en: "Habiganj" },
  { code: "Jamalpur", bn: "জামালপুর", en: "Jamalpur" },
  { code: "Jhalokathi", bn: "ঝালকাঠি", en: "Jhalokathi" },
  { code: "Jhenaidah", bn: "ঝিনাইদহ", en: "Jhenaidah" },
  { code: "Khagrachhari", bn: "খাগড়াছড়ি", en: "Khagrachhari" },
  { code: "Kishoreganj", bn: "কিশোরগঞ্জ", en: "Kishoreganj" },
  { code: "Kurigram", bn: "কুড়িগ্রাম", en: "Kurigram" },
  { code: "Lakshmipur", bn: "লক্ষ্মীপুর", en: "Lakshmipur" },
  { code: "Lalmonirhat", bn: "লালমনিরহাট", en: "Lalmonirhat" },
  { code: "Madaripur", bn: "মাদারীপুর", en: "Madaripur" },
  { code: "Magura", bn: "মাগুরা", en: "Magura" },
  { code: "Meherpur", bn: "মেহেরপুর", en: "Meherpur" },
  { code: "Moulvibazar", bn: "মৌলভীবাজার", en: "Moulvibazar" },
  { code: "Narail", bn: "নড়াইল", en: "Narail" },
  { code: "Netrokona", bn: "নেত্রকোণা", en: "Netrokona" },
  { code: "Nilphamari", bn: "নীলফামারী", en: "Nilphamari" },
  { code: "Panchagarh", bn: "পঞ্চগড়", en: "Panchagarh" },
  { code: "Patuakhali", bn: "পটুয়াখালী", en: "Patuakhali" },
  { code: "Pirojpur", bn: "পিরোজপুর", en: "Pirojpur" },
  { code: "Rajbari", bn: "রাজবাড়ী", en: "Rajbari" },
  { code: "Rangamati", bn: "রাঙ্গামাটি", en: "Rangamati" },
  { code: "Satkhira", bn: "সাতক্ষীরা", en: "Satkhira" },
  { code: "Shariatpur", bn: "শরীয়তপুর", en: "Shariatpur" },
  { code: "Sherpur", bn: "শেরপুর", en: "Sherpur" },
  { code: "Sunamganj", bn: "সুনামগঞ্জ", en: "Sunamganj" },
  { code: "Thakurgaon", bn: "ঠাকুরগাঁও", en: "Thakurgaon" },
];

export function isValidDistrict(code: string): boolean {
  return DISTRICTS.some((d) => d.code === code);
}

export function getDistrictLabel(code: string, lang: "bn" | "en"): string {
  const found = DISTRICTS.find((d) => d.code === code);
  if (!found) return code;
  return lang === "bn" ? found.bn : found.en;
}
