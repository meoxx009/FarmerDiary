export interface DistrictOption {
  code: string;
  nameEn: string;
  nameHi: string;
  lat: number;
  lon: number;
}

export interface StateOption {
  code: string;
  nameEn: string;
  nameHi: string;
  districts: ReadonlyArray<DistrictOption>;
}

export const INDIAN_LOCATIONS: ReadonlyArray<StateOption> = [
  {
    code: "mp",
    nameEn: "Madhya Pradesh",
    nameHi: "मध्य प्रदेश",
    districts: [
      { code: "bhopal", nameEn: "Bhopal", nameHi: "भोपाल", lat: 23.2599, lon: 77.4126 },
      { code: "sehore", nameEn: "Sehore", nameHi: "सीहोर", lat: 23.2032, lon: 77.0844 },
      { code: "indore", nameEn: "Indore", nameHi: "इंदौर", lat: 22.7196, lon: 75.8577 },
      { code: "vidisha", nameEn: "Vidisha", nameHi: "विदिशा", lat: 23.5251, lon: 77.8081 },
      { code: "ujjain", nameEn: "Ujjain", nameHi: "उज्जैन", lat: 23.1765, lon: 75.7885 },
      { code: "jabalpur", nameEn: "Jabalpur", nameHi: "जबलपुर", lat: 23.1815, lon: 79.9864 },
    ],
  },
  {
    code: "rj",
    nameEn: "Rajasthan",
    nameHi: "राजस्थान",
    districts: [
      { code: "jaipur", nameEn: "Jaipur", nameHi: "जयपुर", lat: 26.9124, lon: 75.7873 },
      { code: "kota", nameEn: "Kota", nameHi: "कोटा", lat: 25.2138, lon: 75.8648 },
      { code: "udaipur", nameEn: "Udaipur", nameHi: "उदयपुर", lat: 24.5854, lon: 73.7125 },
    ],
  },
  {
    code: "up",
    nameEn: "Uttar Pradesh",
    nameHi: "उत्तर प्रदेश",
    districts: [
      { code: "lucknow", nameEn: "Lucknow", nameHi: "लखनऊ", lat: 26.8467, lon: 80.9462 },
      { code: "jhansi", nameEn: "Jhansi", nameHi: "झाँसी", lat: 25.4484, lon: 78.5685 },
      { code: "varanasi", nameEn: "Varanasi", nameHi: "वाराणसी", lat: 25.3176, lon: 82.9739 },
      { code: "agra", nameEn: "Agra", nameHi: "आगरा", lat: 27.1767, lon: 78.0081 },
    ],
  },
  {
    code: "mh",
    nameEn: "Maharashtra",
    nameHi: "महाराष्ट्र",
    districts: [
      { code: "nagpur", nameEn: "Nagpur", nameHi: "नागपुर", lat: 21.1458, lon: 79.0882 },
      { code: "pune", nameEn: "Pune", nameHi: "पुणे", lat: 18.5204, lon: 73.8567 },
      { code: "nashik", nameEn: "Nashik", nameHi: "नासिक", lat: 19.9975, lon: 73.7898 },
    ],
  },
  {
    code: "pb",
    nameEn: "Punjab",
    nameHi: "पंजाब",
    districts: [
      { code: "ludhiana", nameEn: "Ludhiana", nameHi: "लुधियाना", lat: 30.901, lon: 75.8573 },
      { code: "amritsar", nameEn: "Amritsar", nameHi: "अमृतसर", lat: 31.634, lon: 74.8723 },
    ],
  },
  {
    code: "gj",
    nameEn: "Gujarat",
    nameHi: "गुजरात",
    districts: [
      { code: "rajkot", nameEn: "Rajkot", nameHi: "राजकोट", lat: 22.3039, lon: 70.8022 },
      { code: "ahmedabad", nameEn: "Ahmedabad", nameHi: "अहमदाबाद", lat: 23.0225, lon: 72.5714 },
    ],
  },
];

export function getStates(
  _mode?: "demo" | "live",
  liveStates?: ReadonlyArray<StateOption>
): ReadonlyArray<StateOption> {
  void _mode;
  return liveStates && liveStates.length > 0 ? liveStates : INDIAN_LOCATIONS;
}

export function getDistricts(
  stateCode: string,
  _mode?: "demo" | "live",
  liveStates?: ReadonlyArray<StateOption>
): ReadonlyArray<DistrictOption> {
  const states = getStates(_mode, liveStates);
  if (!stateCode.trim()) {
    return states.flatMap((s) => s.districts);
  }
  const found = states.find(
    (s) => s.code.toLowerCase() === stateCode.trim().toLowerCase()
  );
  return found?.districts ?? [];
}

export function getDistrictCoordinates(
  stateCode: string,
  districtCode: string
): { lat: number; lon: number } {
  const st = INDIAN_LOCATIONS.find((s) => s.code === stateCode);
  const dt = st?.districts.find((d) => d.code === districtCode);
  if (dt) return { lat: dt.lat, lon: dt.lon };
  for (const state of INDIAN_LOCATIONS) {
    const found = state.districts.find((d) => d.code === districtCode);
    if (found) return { lat: found.lat, lon: found.lon };
  }
  return { lat: 23.2599, lon: 77.4126 };
}

export function approxStraightLineKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c);
}

export function matchStateAndDistrict(
  stateName: string,
  districtName: string
): { stateCode: string; districtCode: string } {
  const sNorm = stateName.trim().toLowerCase();
  const dNorm = districtName.trim().toLowerCase();

  const matchedState =
    INDIAN_LOCATIONS.find(
      (s) =>
        s.nameEn.toLowerCase() === sNorm ||
        sNorm.includes(s.nameEn.toLowerCase()) ||
        s.code === sNorm
    ) ?? INDIAN_LOCATIONS[0];

  if (!matchedState) {
    return { stateCode: "mp", districtCode: "bhopal" };
  }

  const matchedDistrict =
    matchedState.districts.find(
      (d) =>
        d.nameEn.toLowerCase() === dNorm ||
        dNorm.includes(d.nameEn.toLowerCase()) ||
        d.code === dNorm
    ) ?? matchedState.districts[0];

  return {
    stateCode: matchedState.code,
    districtCode: matchedDistrict?.code ?? "bhopal",
  };
}
