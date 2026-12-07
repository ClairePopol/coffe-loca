"use client";

import { useEffect } from "react";
import { isChunkError, reloadOnce } from "@/lib/chunkError";

/** Route-level error page: a missing chunk after a new deploy reloads itself; anything else gets a retry button. */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { if (isChunkError(error)) reloadOnce(); }, [error]);
  return (
    <main style={{ display: "grid", minHeight: "100svh", placeItems: "center", padding: 24, fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
      <div>
        <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>{isChunkError(error) ? "Memperbarui halaman…" : "Ada yang tidak beres"}</h1>
        <p style={{ margin: "0 0 18px", color: "#555" }}>{isChunkError(error) ? "Situs baru saja diperbarui. Halaman dimuat ulang otomatis." : "Halaman gagal ditampilkan. Coba muat ulang."}</p>
        <button type="button" onClick={() => { if (isChunkError(error)) window.location.reload(); else reset(); }} style={{ padding: "12px 22px", border: 0, borderRadius: 10, color: "#fff", background: "#d4232a", font: "inherit", fontWeight: 700, cursor: "pointer" }}>MUAT ULANG</button>
      </div>
    </main>
  );
}
