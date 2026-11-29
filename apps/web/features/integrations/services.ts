import "server-only";
import {
  findPlatformRoot,
  readLocalServiceStatus,
} from "../../../../scripts/lib/local-service-status.mjs";
import type { LocalServiceStatus } from "../../../../scripts/lib/local-service-status.mjs";

export function localServiceChecksEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    return url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  } catch {
    return false;
  }
}

// Coalesce dashboard polls and cap Docker CLI work to once per five seconds.
let cached: { expires: number; value: Promise<LocalServiceStatus> } | undefined;
export function loadLocalServiceStatus(): Promise<LocalServiceStatus> {
  if (!localServiceChecksEnabled()) throw new Error("Local service checks are unavailable.");
  if (!cached || cached.expires <= Date.now()) {
    cached = {
      expires: Date.now() + 5_000,
      value: findPlatformRoot().then(readLocalServiceStatus),
    };
  }
  return cached.value;
}

export const previewServiceStatus: LocalServiceStatus = {
  checked_at: "2026-11-27T16:00:00Z",
  docker: true,
  supabase: true,
  worker: false,
};
