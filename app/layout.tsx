import type { Metadata, Viewport } from "next";
import { Anek_Latin, Tiro_Devanagari_Sanskrit } from "next/font/google";
import "./globals.css";

const display = Tiro_Devanagari_Sanskrit({
  subsets: ["devanagari", "latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-tiro",
  display: "swap",
});

const ui = Anek_Latin({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-anek",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Indian Subcontinent Atlas",
  description: "Explore India, Pakistan, Afghanistan, Bhutan, Nepal, Bangladesh, Sri Lanka and the Maldives, with country borders, rivers, relief and Indian city histories.",
};

export const viewport: Viewport = {
  themeColor: "#1F3A5F",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${ui.variable}`}>
      <body>{children}</body>
    </html>
  );
}
