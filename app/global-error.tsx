"use client";

import { useEffect } from "react";
import { isChunkError, reloadOnce } from "@/lib/chunkError";

/** Last-resort error page (an error in the root layout itself). */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => { if (isChunkError(error)) reloadOnce(); }, [error]);
  return (
    <html lang="id">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif" }}>
        <main style={{ display: "grid", minHeight: "100svh", placeItems: "center", padding: 24, textAlign: "center" }}>
          <div>
            <h1 style={{ fontSize: 22, margin: "0 0 8px" }}>Memperbarui halaman…</h1>
            <p style={{ margin: "0 0 18px", color: "#555" }}>Situs baru saja diperbarui. Kalau halaman tidak muncul sendiri, muat ulang.</p>
            <button type="button" onClick={() => window.location.reload()} style={{ padding: "12px 22px", border: 0, borderRadius: 10, color: "#fff", background: "#d4232a", font: "inherit", fontWeight: 700, cursor: "pointer" }}>MUAT ULANG</button>
          </div>
        </main>
      </body>
    </html>
  );
}
