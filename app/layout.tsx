import type { Metadata, Viewport } from "next";
import { Anek_Latin, Tiro_Devanagari_Sanskrit } from "next/font/google";
import { preconnect } from "react-dom";
import "./globals.css";

const display = Tiro_Devanagari_Sanskrit({
  subsets: ["devanagari", "latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

const ui = Anek_Latin({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-ui",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gupta Atlas",
  description: "An interactive map of India: states, rivers, relief and cities, with their ancient names.",
};

export const viewport: Viewport = {
  themeColor: "#1F3A5F",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Elevation tiles come from this host; opening the connection early shortens the first paint of relief.
  preconnect("https://s3.amazonaws.com", { crossOrigin: "anonymous" });

  return (
    <html lang="en" className={`${display.variable} ${ui.variable}`}>
      <body>{children}</body>
    </html>
  );
}
