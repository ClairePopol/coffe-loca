/** A deploy replaces every JS chunk file (their names contain a content hash). A tab that was opened before the deploy
 *  (or a page served from a half-updated edge) then asks for a chunk that no longer exists: "ChunkLoadError" / "Loading
 *  chunk … failed" / "Failed to fetch dynamically imported module". Next shows that as "Application error: a client-side
 *  exception has occurred". The cure is simply to load the page again, which fetches the new HTML + chunks. */
export function isChunkError(error: unknown): boolean {
  const text = `${(error as { name?: string } | null)?.name ?? ""} ${(error as { message?: string } | null)?.message ?? String(error ?? "")}`;
  return /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(text);
}

/** Reload once per 15 s at most (so a real, persistent failure can't loop). Returns whether it reloaded. */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem("loca-chunk-reload") ?? 0);
    if (Date.now() - last < 15000) return false;
    sessionStorage.setItem("loca-chunk-reload", String(Date.now()));
  } catch { /* storage blocked: reload anyway, once */ }
  window.location.reload();
  return true;
}
