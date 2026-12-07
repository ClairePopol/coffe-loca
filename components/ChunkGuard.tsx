"use client";

import { useEffect } from "react";
import { isChunkError, reloadOnce } from "@/lib/chunkError";

/** Reloads the page when a stale deploy makes a JS chunk disappear (see lib/chunkError.ts), instead of leaving a broken page. */
export default function ChunkGuard() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => { if (isChunkError(event.error ?? event.message)) reloadOnce(); };
    const onRejection = (event: PromiseRejectionEvent) => { if (isChunkError(event.reason)) reloadOnce(); };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  }, []);
  return null;
}
