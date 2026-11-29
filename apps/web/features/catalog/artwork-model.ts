import { validateUuid } from "@/lib/auth/validation";
import { safeCollectionBackgroundUrl } from "@/features/collections/backgrounds";

export const ARTWORK_PAGE_SIZE = 24;

export interface CatalogArtwork {
  artworkKey: string;
  printingId: string;
  faceIndex: number;
  name: string;
  setCode: string;
  setName: string;
  collectorNumber: string;
  language: string;
  imageUrl: string;
}

export interface CatalogArtworkResult {
  items: CatalogArtwork[];
  nextOffset: number | null;
}

export function normalizeArtworkQuery(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function parseCatalogArtworkResult(value: unknown): CatalogArtworkResult | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (!Array.isArray(data.items) || data.items.length > 48) return null;
  if (
    data.next_offset !== null &&
    (!Number.isInteger(data.next_offset) ||
      Number(data.next_offset) < 1 ||
      Number(data.next_offset) > 480)
  )
    return null;
  const items: CatalogArtwork[] = [];
  for (const raw of data.items) {
    if (!raw || typeof raw !== "object") return null;
    const item = raw as Record<string, unknown>;
    const imageUrl = safeCollectionBackgroundUrl(item.image_url);
    if (
      typeof item.printing_id !== "string" ||
      !validateUuid(item.printing_id).ok ||
      !Number.isInteger(item.face_index) ||
      Number(item.face_index) < 0 ||
      Number(item.face_index) > 15 ||
      !imageUrl?.startsWith("https://cards.scryfall.io/") ||
      ["artwork_key", "name", "set_code", "set_name", "collector_number", "language"].some(
        (key) => typeof item[key] !== "string" || !item[key],
      )
    )
      return null;
    items.push({
      artworkKey: String(item.artwork_key),
      printingId: item.printing_id,
      faceIndex: Number(item.face_index),
      name: String(item.name),
      setCode: String(item.set_code),
      setName: String(item.set_name),
      collectorNumber: String(item.collector_number),
      language: String(item.language),
      imageUrl,
    });
  }
  return { items, nextOffset: data.next_offset as number | null };
}
