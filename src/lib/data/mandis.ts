import type { DataMode, Mandi } from "@/lib/types";
import { getDataMode } from "./config";

const DEMO_MANDIS: ReadonlyArray<Mandi> = [
  { id: "bhopal", nameEn: "Bhopal (Karond)", nameHi: "भोपाल (करोंद)", district: "bhopal", state: "mp", demo: true },
  { id: "bhopal-berasia", nameEn: "Berasia", nameHi: "बैरसिया", district: "bhopal", state: "mp", demo: true },
  { id: "sehore", nameEn: "Sehore", nameHi: "सीहोर", district: "sehore", state: "mp", demo: true },
  { id: "sehore-ashta", nameEn: "Ashta", nameHi: "आष्टा", district: "sehore", state: "mp", demo: true },
  { id: "indore", nameEn: "Indore (Choithram)", nameHi: "इंदौर (चोइथराम)", district: "indore", state: "mp", demo: true },
  { id: "indore-mhow", nameEn: "Mhow", nameHi: "महू", district: "indore", state: "mp", demo: true },
  { id: "indore-sanwer", nameEn: "Sanwer", nameHi: "सांवेर", district: "indore", state: "mp", demo: true },
  { id: "vidisha", nameEn: "Vidisha", nameHi: "विदिशा", district: "vidisha", state: "mp", demo: true },
  { id: "ujjain", nameEn: "Ujjain", nameHi: "उज्जैन", district: "ujjain", state: "mp", demo: true },
  { id: "jabalpur", nameEn: "Jabalpur", nameHi: "जबलपुर", district: "jabalpur", state: "mp", demo: true },
  { id: "jaipur", nameEn: "Jaipur (Muhana)", nameHi: "जयपुर (मुहाना)", district: "jaipur", state: "rj", demo: true },
  { id: "jaipur-chomu", nameEn: "Chomu", nameHi: "चौमूँ", district: "jaipur", state: "rj", demo: true },
  { id: "kota", nameEn: "Kota", nameHi: "कोटा", district: "kota", state: "rj", demo: true },
  { id: "udaipur", nameEn: "Udaipur", nameHi: "उदयपुर", district: "udaipur", state: "rj", demo: true },
  { id: "lucknow", nameEn: "Lucknow (Dubagga)", nameHi: "लखनऊ (दुबग्गा)", district: "lucknow", state: "up", demo: true },
  { id: "lucknow-malihabad", nameEn: "Malihabad", nameHi: "मलिहाबाद", district: "lucknow", state: "up", demo: true },
  { id: "jhansi", nameEn: "Jhansi", nameHi: "झाँसी", district: "jhansi", state: "up", demo: true },
  { id: "varanasi", nameEn: "Varanasi", nameHi: "वाराणसी", district: "varanasi", state: "up", demo: true },
  { id: "agra", nameEn: "Agra", nameHi: "आगरा", district: "agra", state: "up", demo: true },
  { id: "nagpur", nameEn: "Nagpur (Kalamna)", nameHi: "नागपुर (कलमना)", district: "nagpur", state: "mh", demo: true },
  { id: "nagpur-kalmeshwar", nameEn: "Kalmeshwar", nameHi: "कलमेश्वर", district: "nagpur", state: "mh", demo: true },
  { id: "pune", nameEn: "Pune (Marketyard)", nameHi: "पुणे (मार्केटयार्ड)", district: "pune", state: "mh", demo: true },
  { id: "pune-baramati", nameEn: "Baramati", nameHi: "बारामती", district: "pune", state: "mh", demo: true },
  { id: "nashik", nameEn: "Nashik", nameHi: "नासिक", district: "nashik", state: "mh", demo: true },
  { id: "ludhiana", nameEn: "Ludhiana", nameHi: "लुधियाना", district: "ludhiana", state: "pb", demo: true },
  { id: "ludhiana-khanna", nameEn: "Khanna", nameHi: "खन्ना", district: "ludhiana", state: "pb", demo: true },
  { id: "amritsar", nameEn: "Amritsar", nameHi: "अमृतसर", district: "amritsar", state: "pb", demo: true },
  { id: "rajkot", nameEn: "Rajkot (Bedi)", nameHi: "राजकोट (बेदी)", district: "rajkot", state: "gj", demo: true },
  { id: "rajkot-gondal", nameEn: "Gondal", nameHi: "गोंडल", district: "rajkot", state: "gj", demo: true },
  { id: "ahmedabad", nameEn: "Ahmedabad", nameHi: "अहमदाबाद", district: "ahmedabad", state: "gj", demo: true },
];

export function getMandisInDistrict(district: string): ReadonlyArray<Mandi> {
  const mode = getDataMode();
  if (mode === "live") {
    return [];
  }
  const normalized = district.trim().toLowerCase();
  return DEMO_MANDIS.filter((m) => m.district.toLowerCase() === normalized);
}

export function getMandisInState(state: string): ReadonlyArray<Mandi> {
  const mode = getDataMode();
  if (mode === "live") {
    return [];
  }
  const normalized = state.trim().toLowerCase();
  return DEMO_MANDIS.filter((m) => m.state.toLowerCase() === normalized);
}

export function getMandis(
  state?: string,
  district?: string,
  modeOverride?: DataMode,
  liveMandis?: ReadonlyArray<Mandi>
): ReadonlyArray<Mandi> {
  const mode = getDataMode(modeOverride);
  const pool = mode === "live" ? liveMandis ?? [] : DEMO_MANDIS;
  return pool.filter((m) => {
    if (state && m.state.toLowerCase() !== state.trim().toLowerCase()) {
      return false;
    }
    if (district && m.district.toLowerCase() !== district.trim().toLowerCase()) {
      return false;
    }
    return true;
  });
}

export function listAllMandis(): ReadonlyArray<Mandi> {
  return getDataMode() === "live" ? [] : DEMO_MANDIS;
}
