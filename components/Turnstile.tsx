"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/** Public site key of the Cloudflare Turnstile widget (Loca's Cloudflare account). Empty = no captcha shown.
 *  The matching secret key lives only in Supabase (Auth → Bot and Abuse Protection), which checks every token
 *  server-side on sign-up and sign-in, so the check cannot be skipped by calling the API directly. */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

type WidgetOptions = {
  sitekey: string;
  theme?: "light" | "dark" | "auto";
  size?: "normal" | "flexible" | "compact";
  language?: string;
  action?: string;
  appearance?: "always" | "execute" | "interaction-only";
  "refresh-expired"?: "auto" | "manual" | "never";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: () => boolean | void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: WidgetOptions) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

/** Loads Cloudflare's script once, only on pages that show the widget (login/register). */
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null; // allow a retry on the next mount
      reject(new Error("Turnstile gagal dimuat"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

export type TurnstileHandle = {
  /** Tokens are single-use: call after every sign-in/sign-up attempt to get a fresh one. */
  reset: () => void;
};

type Props = {
  onToken: (token: string | null) => void;
  onError?: () => void;
  theme?: "light" | "dark" | "auto";
  className?: string;
};

const Turnstile = forwardRef<TurnstileHandle, Props>(function Turnstile({ onToken, onError, theme = "dark", className }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const callbacks = useRef({ onToken, onError });
  callbacks.current = { onToken, onError };

  useImperativeHandle(ref, () => ({
    reset() {
      callbacks.current.onToken(null);
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
    },
  }), []);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme,
          size: "flexible",
          language: "id",
          action: "auth",
          "refresh-expired": "auto",
          callback: (token) => callbacks.current.onToken(token),
          "expired-callback": () => callbacks.current.onToken(null),
          "error-callback": () => {
            callbacks.current.onToken(null);
            callbacks.current.onError?.();
            return true; // handled: Turnstile keeps retrying on its own
          },
        });
      })
      .catch(() => callbacks.current.onError?.());
    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [theme]);

  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={box} className={className} />;
});

export default Turnstile;
