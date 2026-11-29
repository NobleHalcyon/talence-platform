import type { CollectionBackground } from "./types";

export const DEFAULT_COLLECTION_BACKGROUND: CollectionBackground = {
  kind: "default",
  siteId: null,
  printingId: null,
  faceIndex: null,
  label: "Default Talence",
  imageUrl: null,
};

/** Images come from the published site registry or the existing catalog CDN only. */
export function safeCollectionBackgroundUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (/^\/backgrounds\/[A-Za-z0-9/_-]+\.(avif|webp|png|jpg|jpeg|svg)$/.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "cards.scryfall.io" &&
      !url.username &&
      !url.password &&
      !url.port
      ? url.href
      : null;
  } catch {
    return null;
  }
}
