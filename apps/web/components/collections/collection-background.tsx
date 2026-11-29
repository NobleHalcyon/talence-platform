"use client";
/* eslint-disable @next/next/no-img-element -- Catalog artwork and published site assets use their original CDN/static files. */
import { useState, type ReactNode } from "react";
import type { CollectionBackground } from "@/features/collections/types";
import { safeCollectionBackgroundUrl } from "@/features/collections/backgrounds";
import styles from "./collection-detail.module.css";
import artworkStyles from "./collection-artwork.module.css";

export function CollectionBackgroundSurface({
  background,
  children,
}: {
  background: CollectionBackground;
  children: ReactNode;
}) {
  return (
    <div className={styles.canvas}>
      <CollectionArtwork background={background} />
      {children}
    </div>
  );
}

export function CollectionArtwork({
  background,
  surface = "page",
}: {
  background: CollectionBackground;
  surface?: "page" | "tile";
}) {
  const url = safeCollectionBackgroundUrl(background.imageUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return url && failedUrl !== url ? (
    <div
      className={surface === "page" ? artworkStyles.page : artworkStyles.tile}
      aria-hidden="true"
      data-collection-artwork={surface}
    >
      <img
        key={url}
        src={url}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        className={artworkStyles.image}
        onError={() => setFailedUrl(url)}
      />
      <div className={artworkStyles.veil} />
    </div>
  ) : null;
}
