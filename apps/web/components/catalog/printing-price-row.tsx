"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Badge, CardImage } from "@talence/ui";
import {
  CARD_PROVIDERS,
  cardDetailHref,
  languageBadge,
  languageName,
  type CardPriceRow,
  type CardProvider,
} from "@/features/catalog/card-detail";
import { ProviderPrice } from "./provider-price";
import styles from "./unified-card.module.css";

const label = (value: string) => value.replace(/\b\w/g, (c) => c.toUpperCase());

export function PrintingPriceRow({
  row,
  current,
  backHref,
  days,
}: {
  row: CardPriceRow;
  current: boolean;
  backHref: string;
  days: number;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<{ left: number; top: number; width: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const href = cardDetailHref(row.id, backHref, { finish: row.finish, days: String(days) });
  function keepOpen() {
    if (timer.current) clearTimeout(timer.current);
  }
  function closeSoon() {
    keepOpen();
    timer.current = setTimeout(() => setPreview(null), 180);
  }
  function show(element: HTMLElement, pointerX?: number) {
    keepOpen();
    if (!row.imageUri) return;
    const bounds = element.getBoundingClientRect();
    const width = Math.min(240, window.innerWidth - 32, (window.innerHeight - 64) / 1.4);
    const height = width * 1.4;
    setPreview({
      width,
      left: Math.max(
        16,
        Math.min((pointerX ?? bounds.left + bounds.width) + 20, window.innerWidth - width - 16),
      ),
      top: Math.max(
        16,
        Math.min(bounds.top - height / 2 + bounds.height / 2, window.innerHeight - height - 16),
      ),
    });
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (!preview) return;
    const dismiss = () => setPreview(null);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("keydown", escape);
    };
  }, [preview]);
  return (
    <>
      <tr
        className={styles.priceRow}
        aria-current={current ? "true" : undefined}
        onPointerEnter={(event) => {
          if (
            event.pointerType === "mouse" &&
            window.matchMedia("(hover: hover) and (pointer: fine)").matches
          )
            show(event.currentTarget, event.clientX);
        }}
        onPointerLeave={closeSoon}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a, button, input, [role='button']")) return;
          router.push(href);
        }}
      >
        <td data-label="Set name">
          <Link
            href={href}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible")) show(event.currentTarget);
            }}
            onBlur={closeSoon}
          >
            {row.setName}
          </Link>
        </td>
        <td data-label="Set code">{row.setCode.toUpperCase()}</td>
        <td data-label="Collector’s number">{row.collectorNumber}</td>
        <td data-label="Language">
          <span title={languageName(row.language)}>
            {row.language === "en" ? (
              "EN"
            ) : (
              <Badge tone="information">{languageBadge(row.language)}</Badge>
            )}
          </span>
        </td>
        <td data-label="Rarity">{row.rarity ? label(row.rarity) : "—"}</td>
        <td data-label="Finish">{label(row.finish)}</td>
        {(Object.keys(CARD_PROVIDERS) as CardProvider[]).map((provider) => (
          <td key={provider} data-label={CARD_PROVIDERS[provider].name}>
            <ProviderPrice provider={provider} quote={row.prices[provider]} icon={false} />
          </td>
        ))}
      </tr>
      {preview
        ? createPortal(
            <aside
              className={styles.printingPreview}
              aria-label="Printing preview"
              style={
                {
                  "--preview-left": `${preview.left}px`,
                  "--preview-top": `${preview.top}px`,
                  "--preview-width": `${preview.width}px`,
                } as CSSProperties
              }
              onPointerEnter={keepOpen}
              onPointerLeave={closeSoon}
              onFocus={keepOpen}
              onBlur={closeSoon}
            >
              <Link
                href={href}
                aria-label={`View ${row.setName} #${row.collectorNumber}, ${label(row.finish)}`}
              >
                <CardImage
                  src={row.imageUri}
                  alt={`${row.setName} #${row.collectorNumber} (${languageName(row.language)})`}
                  unframed
                />
              </Link>
            </aside>,
            document.body,
          )
        : null}
    </>
  );
}
