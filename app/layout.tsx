import type { Metadata, Viewport } from "next";
import { Anek_Latin, Noto_Sans_Brahmi, Tiro_Devanagari_Sanskrit } from "next/font/google";
import "./globals.css";

const display = Tiro_Devanagari_Sanskrit({
  subsets: ["devanagari", "latin", "latin-ext"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-tiro",
  display: "swap",
});

const ui = Anek_Latin({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-anek",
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
    "Explore 129 Gupta-period monuments, shrines, rock-cut caves, stupas, pillars and architectural inscriptions across the Indian subcontinent.",
};

export const viewport: Viewport = {
  themeColor: "#1F3A5F",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${ui.variable} ${brahmi.variable}`}>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
