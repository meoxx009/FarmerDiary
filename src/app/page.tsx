import type { Metadata } from "next";
import { LandingView } from "@/components/landing/landing-view";

export const metadata: Metadata = {
  title: "FarmerDiary: AI decision partner for Indian farmers",
  description:
    "Latest daily mandi rates, net profit calculator, season planner, crop health guidance, and offline season diary in Hindi and English.",
  openGraph: {
    title: "FarmerDiary: AI decision partner for Indian farmers",
    description:
      "Latest daily mandi rates, net profit calculator, season planner, and offline season diary in Hindi and English.",
    type: "website",
    siteName: "FarmerDiary",
  },
};

export default function LandingPage() {
  return <LandingView />;
}
