import type { Metadata } from "next";
import { PageFooter } from "@/components/PageShell";
import StoreHeader from "@/components/store/StoreHeader";
import Leaderboard from "@/components/store/Leaderboard";

export const metadata: Metadata = {
  title: "LEADERBOARD — Loca Mart",
  description: "Player Loca Mart dengan piala & medali terbanyak dari weekly event Pokémon & Riftbound.",
};

export default function StoreLeaderboardPage() {
  return (
    <main className="page-shell store-page store-pixel">
      <StoreHeader />
      <Leaderboard />
      <PageFooter items={["LOCA MART · MEDAN", "BUY · SELL · TRADE", "© 2026"]} />
    </main>
  );
}
