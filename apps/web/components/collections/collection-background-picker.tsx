"use client";
/* eslint-disable @next/next/no-img-element -- Picker previews use original catalog CDN and site-published assets. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, FormField, InlineAlert, SearchInput, Select } from "@talence/ui";
import {
  normalizeArtworkQuery,
  type CatalogArtwork,
  type CatalogArtworkResult,
} from "@/features/catalog/artwork-model";
import { DEFAULT_COLLECTION_BACKGROUND } from "@/features/collections/backgrounds";
import type { CollectionBackground, SiteCollectionBackground } from "@/features/collections/types";
import styles from "./collection-detail.module.css";

function CatalogArtworkPicker({
  value,
  onChange,
}: {
  value: CollectionBackground;
  onChange: (value: CollectionBackground) => void;
}) {
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  const [items, setItems] = useState<CatalogArtwork[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (term: string, offset = 0) => {
    if (normalizeArtworkQuery(term).length < 2) return;
    if (debounce.current) clearTimeout(debounce.current);
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    if (!offset) {
      setItems([]);
      setNextOffset(null);
    }
    try {
      const parameters = new URLSearchParams({ q: term, offset: String(offset) });
      const response = await fetch(`/api/catalog/artwork?${parameters}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      const result = (await response.json()) as { ok: boolean; data?: CatalogArtworkResult };
      if (!response.ok || !result.ok || !result.data) throw new Error("search_failed");
      const incoming = result.data.items;
      if (controller.signal.aborted) return;
      setItems((current) => {
        const combined = offset ? [...current, ...incoming] : incoming;
        return combined
          .filter(
            (item, index) =>
              combined.findIndex((other) => other.artworkKey === item.artworkKey) === index,
          )
          .slice(0, 120);
      });
      setNextOffset(result.data.nextOffset);
      setSearched(term);
    } catch {
      if (!controller.signal.aborted)
        setError("Catalog artwork could not be loaded. Try searching again.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (normalizeArtworkQuery(term).length >= 2)
      debounce.current = setTimeout(() => void search(term), 350);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      request.current?.abort();
    };
  }, [query, search]);

  return (
    <div className={styles.catalogPicker}>
      <div className={styles.searchRow}>
        <FormField
          inputId="background-card-search"
          label="Search catalog artwork"
          className={styles.searchField}
        >
          <SearchInput
            value={query}
            maxLength={120}
            placeholder="Card name, e.g. Jace or Black Lotus"
            onChange={(event) => {
              request.current?.abort();
              setQuery(event.target.value);
              setItems([]);
              setNextOffset(null);
              setSearched("");
              setBusy(false);
              setError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void search(query.trim());
              }
            }}
          />
        </FormField>
        <Button
          variant="secondary"
          disabled={normalizeArtworkQuery(query).length < 2 || busy}
          onClick={() => void search(query.trim())}
        >
          Search art
        </Button>
      </div>
      {error ? (
        <InlineAlert title="Search unavailable" tone="warning">
          {error}
        </InlineAlert>
      ) : null}
      <p className={styles.settingsNote} role="status">
        {busy
          ? "Searching catalog…"
          : searched
            ? items.length
              ? `${items.length} artwork choices for “${searched}”. Known repeated illustrations are grouped.`
              : `No artwork found for “${searched}”. Try part of the card's name.`
            : "Search by card name. Closest names appear first, including alternate artwork and card faces."}
      </p>
      <div className={styles.artworkGrid}>
        {items.map((item) => (
          <button
            key={item.artworkKey}
            type="button"
            className={styles.artworkOption}
            aria-pressed={
              value.printingId === item.printingId && value.faceIndex === item.faceIndex
            }
            onClick={() =>
              onChange({
                kind: "printing",
                siteId: null,
                printingId: item.printingId,
                faceIndex: item.faceIndex,
                label: `${item.name} · ${item.setCode.toUpperCase()} #${item.collectorNumber}`,
                imageUrl: item.imageUrl,
              })
            }
          >
            <img
              className={styles.artworkImage}
              src={item.imageUrl}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
            />
            <strong>{item.name}</strong>{" "}
            <span>
              {item.setCode.toUpperCase()} #{item.collectorNumber} · {item.language.toUpperCase()}
            </span>
          </button>
        ))}
      </div>
      {nextOffset !== null && items.length < 120 ? (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void search(searched, nextOffset)}
        >
          More artwork
        </Button>
      ) : null}
      {items.length >= 120 ? (
        <p className={styles.settingsNote}>Refine your search to find more specific artwork.</p>
      ) : null}
    </div>
  );
}

export function CollectionBackgroundPicker({
  value,
  onChange,
  siteBackgrounds,
}: {
  value: CollectionBackground;
  onChange: (value: CollectionBackground) => void;
  siteBackgrounds: SiteCollectionBackground[];
}) {
  return (
    <div className={styles.backgroundPicker}>
      <input type="hidden" name="backgroundKind" value={value.kind} />
      <input type="hidden" name="backgroundSiteId" value={value.siteId ?? ""} />
      <input type="hidden" name="backgroundPrintingId" value={value.printingId ?? ""} />
      <input type="hidden" name="backgroundFaceIndex" value={value.faceIndex ?? ""} />
      <FormField inputId="collection-background-source" label="Background">
        <Select
          value={value.kind}
          onChange={(event) =>
            onChange({
              ...DEFAULT_COLLECTION_BACKGROUND,
              kind: event.target.value as CollectionBackground["kind"],
              label: null,
            })
          }
        >
          <option value="default">Default Talence</option>
          <option value="site">Site backgrounds</option>
          <option value="printing">Catalog card artwork</option>
        </Select>
      </FormField>
      {value.kind === "site" ? (
        siteBackgrounds.length ? (
          <div className={styles.artworkGrid}>
            {siteBackgrounds.map((item) => (
              <button
                key={item.id}
                type="button"
                className={styles.artworkOption}
                aria-pressed={value.siteId === item.id}
                onClick={() =>
                  onChange({
                    ...DEFAULT_COLLECTION_BACKGROUND,
                    kind: "site",
                    siteId: item.id,
                    label: item.name,
                    imageUrl: item.imageUrl,
                  })
                }
              >
                <img className={styles.artworkImage} src={item.imageUrl} alt="" loading="lazy" />
                <strong>{item.name}</strong>
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.settingsNote}>
            Site backgrounds will appear here when published. You can use the default or choose
            catalog artwork.
          </p>
        )
      ) : null}
      {value.kind === "printing" ? (
        <CatalogArtworkPicker value={value} onChange={onChange} />
      ) : null}
      {value.imageUrl ? (
        <figure className={styles.preview}>
          <img
            className={styles.previewImage}
            src={value.imageUrl}
            alt={`Selected background: ${value.label ?? "Catalog artwork"}`}
            referrerPolicy="no-referrer"
          />
          <figcaption>{value.label}</figcaption>
          <p className={styles.settingsNote}>
            Save changes to use this image on the collection page and its Collections card.
          </p>
        </figure>
      ) : value.kind !== "default" && (value.printingId || value.siteId) ? (
        <p className={styles.settingsNote}>
          The saved background is unavailable. Choose another background or use Default Talence.
        </p>
      ) : null}
    </div>
  );
}
