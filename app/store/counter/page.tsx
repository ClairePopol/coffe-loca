import type { Metadata } from "next";
import StoreHeader from "@/components/store/StoreHeader";
import RiftboundCounter from "@/components/store/RiftboundCounter";

export const metadata: Metadata = {
  title: "COUNTER RIFTBOUND — Loca Mart",
  description: "Counter skor & XP untuk dua player Riftbound: nama bisa diganti, latar sesuai champion yang dipakai.",
};

export default function RiftboundCounterPage() {
  return (
    <main className="page-shell store-page store-pixel rbc-page">
      <StoreHeader />
      <RiftboundCounter />
    </main>
  );
}
