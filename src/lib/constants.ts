export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const VEHICLE_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const DOCUMENT_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export interface TruckTypeOption {
  code: string;
  bn: string;
  en: string;
}

export const TRUCK_TYPES: TruckTypeOption[] = [
  { code: "pickup", bn: "পিকআপ", en: "Pickup" },
  { code: "mini_truck", bn: "মিনি ট্রাক", en: "Mini truck" },
  { code: "covered_van", bn: "কাভার্ড ভ্যান", en: "Covered van" },
  { code: "medium_truck", bn: "মাঝারি ট্রাক", en: "Medium truck" },
  { code: "large_truck", bn: "বড় ট্রাক", en: "Large truck" },
  { code: "trailer", bn: "ট্রেইলার / লরি", en: "Trailer / Lorry" },
];

export function isValidTruckType(code: string): boolean {
  return TRUCK_TYPES.some((t) => t.code === code);
}

export function getTruckTypeLabel(code: string, lang: "bn" | "en"): string {
  const found = TRUCK_TYPES.find((t) => t.code === code);
  if (!found) return code;
  return lang === "bn" ? found.bn : found.en;
}

export const OWNER_DOC_TYPES = ["nid", "license"] as const;
export const VEHICLE_DOC_TYPES = ["registration", "fitness"] as const;
export type DocType = (typeof OWNER_DOC_TYPES)[number] | (typeof VEHICLE_DOC_TYPES)[number];

export function getDocTypeLabel(docType: DocType, lang: "bn" | "en"): string {
  const map: Record<DocType, { bn: string; en: string }> = {
    nid: { bn: "জাতীয় পরিচয়পত্র (NID)", en: "NID" },
    license: { bn: "ড্রাইভিং লাইসেন্স", en: "Driving license" },
    registration: { bn: "গাড়ির রেজিস্ট্রেশন", en: "Registration" },
    fitness: { bn: "ফিটনেস সার্টিফিকেট", en: "Fitness certificate" },
  };
  return map[docType][lang];
}

export function normalizePlate(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toUpperCase();
}

export interface CargoTypeOption {
  code: string;
  bn: string;
  en: string;
}

export const CARGO_TYPES: CargoTypeOption[] = [
  { code: "agriculture", bn: "কৃষিপণ্য", en: "Agricultural produce" },
  { code: "garments", bn: "গার্মেন্টস", en: "Garments" },
  { code: "construction", bn: "নির্মাণ সামগ্রী", en: "Construction material" },
  { code: "furniture", bn: "আসবাবপত্র ও বাসা বদল", en: "Furniture & household" },
  { code: "electronics", bn: "ইলেকট্রনিক্স", en: "Electronics" },
  { code: "packaged", bn: "প্যাকেটজাত পণ্য", en: "Packaged goods" },
  { code: "other", bn: "অন্যান্য", en: "Other" },
];

export function isValidCargoType(code: string): boolean {
  return CARGO_TYPES.some((c) => c.code === code);
}

export function getCargoTypeLabel(code: string, lang: "bn" | "en"): string {
  const found = CARGO_TYPES.find((c) => c.code === code);
  if (!found) return code;
  return lang === "bn" ? found.bn : found.en;
}
