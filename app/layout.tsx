import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  EB_Garamond,
  Noto_Sans_Brahmi,
  Noto_Serif_Devanagari,
  Source_Sans_3,
  Spectral,
} from "next/font/google";
import AtlasTooltips from "@/components/AtlasTooltips";
import "./globals.css";

// `subsets` only chooses which files are fetched ahead of time; the Latin Extended letters used in
// transliteration (ā, ī, ś, ṣ …) still load when a page needs them. Keeping the list to "latin"
// roughly halves the font download that the first view waits on.
const display = Spectral({
  subsets: ["latin"],
  weight: ["400", "600"],
  style: ["normal", "italic"],
  variable: "--font-spectral",
  display: "swap",
});

const ui = Source_Sans_3({
  subsets: ["latin"],
  variable: "--font-source-sans",
  display: "swap",
});

const brahmi = Noto_Sans_Brahmi({
  subsets: ["brahmi"],
  weight: "400",
  variable: "--font-brahmi",
  display: "swap",
});

// Main title.
const title = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-cormorant",
  display: "swap",
});

// Names on the map: cities, rivers, seas, regions.
const mapLabels = EB_Garamond({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-eb-garamond",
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
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${ui.variable} ${brahmi.variable} ${title.variable} ${mapLabels.variable} ${devanagari.variable}`}>
      <head>
        {/* Before the first paint: a reader who has already seen the opening in this session, or who
            followed a link to one site, goes straight to the map (see OpeningScreen.module.css). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(sessionStorage.getItem("gupta-atlas-intro-seen-v1")==="1"||new URLSearchParams(location.search).get("site"))document.documentElement.dataset.intro="skip"}catch(e){}',
          }}
        />
        <link rel="preconnect" href="https://server.arcgisonline.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://services.arcgisonline.com" crossOrigin="anonymous" />
      </head>
      <body suppressHydrationWarning>
        {children}
        <AtlasTooltips />
      </body>
    </html>
  );
}
