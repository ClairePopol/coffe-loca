import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import ChunkGuard from "@/components/ChunkGuard";

export const metadata: Metadata = {
  title: "COFFEE LOCA — Coffee LOCA-tion for coffee, food & hangout",
  description:
    "Coffee LOCA-tion for coffee, food & hangout — now get TCG, boardgame & mahjong. Medan.",
  openGraph: {
    title: "COFFEE LOCA — Coffee LOCA-tion for coffee, food & hangout",
    description: "Your LOCA-tion for Coffee Food Hangout. Medan.",
    siteName: "Coffee Loca",
    locale: "id_ID",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#090502",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id">
      <body><ChunkGuard />{children}</body>
    </html>
  );
}
