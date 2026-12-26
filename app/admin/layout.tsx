import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Curator Studio — Gupta India",
  description: "Editorial workspace for managing sites, placements, motifs, and sources.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
