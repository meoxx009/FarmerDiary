import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Inter,
  Noto_Sans_Devanagari,
} from "next/font/google";
import { I18nProvider } from "@/i18n/i18n-context";
import { MotionRoot } from "@/components/motion";
import { AppShell } from "@/components/shell/app-shell";
import { SmokeBackground } from "@/components/ui/smoke-background";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const bricolageGrotesque = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari", "latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "FARMERDIARY — किसान का खाता",
  description:
    "AI decision app for Indian farmers: latest daily mandi rates, net profit calculator, weather advice, and season expense diary.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "FarmerDiary",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#FAF8F3",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="hi"
      className={`${bricolageGrotesque.variable} ${inter.variable} ${notoDevanagari.variable} h-full antialiased`}
    >
      <body className="relative min-h-dvh flex flex-col bg-ivory text-ink selection:bg-lime selection:text-ink">
        <I18nProvider>
          <MotionRoot>
            <SmokeBackground />
            <TooltipProvider delayDuration={180}>
              <AppShell>{children}</AppShell>
            </TooltipProvider>
          </MotionRoot>
        </I18nProvider>
      </body>
    </html>
  );
}
