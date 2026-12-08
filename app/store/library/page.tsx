import type { Metadata } from "next";
import StoreHeader from "@/components/store/StoreHeader";
import CardLibrary from "@/components/store/CardLibrary";

export const metadata: Metadata = {
  title: "LIBRARY CARD — Loca Mart",
  description: "Katalog kartu Riftbound: cari nama, filter set, tipe, domain, dan rarity.",
};

export default function LibraryPage() {
  return (
    <main className="page-shell store-page store-pixel lib-page">
      <StoreHeader />
      <CardLibrary />
    </main>
  );
}
