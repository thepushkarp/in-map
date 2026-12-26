import type { Metadata, Viewport } from "next";
import { Noto_Sans_Brahmi, Source_Sans_3, Spectral } from "next/font/google";
import AtlasTooltips from "@/components/AtlasTooltips";
import "./globals.css";

const display = Spectral({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-spectral",
  display: "swap",
});

const ui = Source_Sans_3({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-source-sans",
  display: "swap",
});

const brahmi = Noto_Sans_Brahmi({
  subsets: ["brahmi"],
  weight: "400",
  variable: "--font-brahmi",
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
  title: "Gupta India",
  description: DESCRIPTION,
  openGraph: {
    title: "Gupta India",
    description: DESCRIPTION,
    type: "website",
    siteName: "Gupta India",
  },
  twitter: {
    card: "summary_large_image",
    title: "Gupta India",
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  themeColor: "#BBD2D9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${ui.variable} ${brahmi.variable}`}>
      <head>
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
