import type { Metadata, Viewport } from "next";
import {
  Inter,
  Noto_Sans_Brahmi,
  Noto_Serif_Devanagari,
  Source_Serif_4,
} from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import AtlasTooltips from "@/components/AtlasTooltips";
import "./globals.css";

// Refined editorial serif for headings, opening title, and map labels (full IAST Latin diacritic coverage).
const display = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-source-serif",
  display: "swap",
});

// Clean, uniform sans-serif for all English body copy, controls, metadata, and UI chrome.
const ui = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

const brahmi = Noto_Sans_Brahmi({
  subsets: ["brahmi"],
  weight: "400",
  variable: "--font-brahmi",
  display: "swap",
});

// Used for a handful of words only, so it is fetched when one of them is on screen.
const devanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  weight: ["400"],
  preload: false,
  variable: "--font-noto-devanagari",
  display: "swap",
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

const DESCRIPTION =
  "Monuments and inscriptions across the Indian subcontinent, 319–675 CE.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Remnants of the Gupta Age",
  description: DESCRIPTION,
  openGraph: {
    title: "Remnants of the Gupta Age",
    description: DESCRIPTION,
    type: "website",
    siteName: "Remnants of the Gupta Age",
  },
  twitter: {
    card: "summary_large_image",
    title: "Remnants of the Gupta Age",
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: "#BBD2D9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${ui.variable} ${brahmi.variable} ${devanagari.variable}`}>
      <head>
        {/* Before the first paint: a reader who followed a direct link to one site goes straight
            to the map; normal visits and hard reloads always show the opening (see OpeningScreen.module.css). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(new URLSearchParams(location.search).get("site"))document.documentElement.dataset.intro="skip"}catch(e){}',
          }}
        />
        <link rel="preconnect" href="https://server.arcgisonline.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://services.arcgisonline.com" crossOrigin="anonymous" />
      </head>
      <body suppressHydrationWarning>
        {children}
        <AtlasTooltips />
        <SpeedInsights />
      </body>
    </html>
  );
}
