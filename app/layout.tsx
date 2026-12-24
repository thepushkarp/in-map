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

export const metadata: Metadata = {
  title: "Atlas of the Gupta Age",
  description:
    "Explore Gupta-period temples, rock-cut caves, inscriptions, and archaeological sites across the Indian subcontinent.",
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
