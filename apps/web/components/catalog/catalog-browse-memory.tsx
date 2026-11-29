"use client";

import { useEffect } from "react";

const STORAGE_PREFIX = "talence:catalog-scroll:";

export function CatalogBrowseMemory({
  cacheKey,
  ready = true,
}: {
  cacheKey: string;
  ready?: boolean;
}) {
  useEffect(() => {
    if (!ready) return;
    const main = document.getElementById("main-content");
    const storageKey = `${STORAGE_PREFIX}${cacheKey}`;
    let position = { main: main?.scrollTop ?? 0, window: window.scrollY };
    let restoreFrame = 0;
    let leaving = false;

    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { main?: number; window?: number };
        const offset = (value: unknown) =>
          typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
        position = { main: offset(saved.main), window: offset(saved.window) };
        restoreFrame = requestAnimationFrame(() => {
          restoreFrame = requestAnimationFrame(() => {
            if (main) main.scrollTop = position.main;
            window.scrollTo(0, position.window);
          });
        });
      }
    } catch {
      // Scroll restoration is intentionally best-effort.
    }

    const persist = () => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(position));
      } catch {
        // Storage may be unavailable in privacy modes; URL state remains authoritative.
      }
    };
    const remember = () => {
      if (leaving) return;
      position = { main: main?.scrollTop ?? 0, window: window.scrollY };
      persist();
    };
    const beforeNavigate = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.download) return;
      const destination = new URL(link.href);
      if (
        destination.origin !== window.location.origin ||
        destination.pathname + destination.search ===
          window.location.pathname + window.location.search
      )
        return;
      remember();
      leaving = true;
    };

    main?.addEventListener("click", beforeNavigate, true);
    main?.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("pagehide", remember);
    return () => {
      // React may already have shortened the page; keep the last browse offset.
      persist();
      cancelAnimationFrame(restoreFrame);
      main?.removeEventListener("click", beforeNavigate, true);
      main?.removeEventListener("scroll", remember);
      window.removeEventListener("scroll", remember);
      window.removeEventListener("pagehide", remember);
    };
  }, [cacheKey, ready]);

  return null;
}
