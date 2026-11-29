"use client";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  CARD_PROVIDERS,
  type CardProvider,
  type CardMarketData,
} from "@/features/catalog/card-detail";
import { ProviderIcon, priceAmount } from "./provider-price";
import styles from "./unified-card.module.css";

const compactQuery = "(max-width: 47.999rem)";
function subscribeToWidth(changed: () => void) {
  const query = window.matchMedia?.(compactQuery);
  query?.addEventListener("change", changed);
  return () => query?.removeEventListener("change", changed);
}
const compactSnapshot = () => window.matchMedia?.(compactQuery).matches ?? false;
const serverSnapshot = () => false;

export function CardPriceChart({ points }: { points: CardMarketData["points"] }) {
  const compact = useSyncExternalStore(subscribeToWidth, compactSnapshot, serverSnapshot);
  const width = compact ? 420 : 820;
  const right = width - 28;
  const [hidden, setHidden] = useState<CardProvider[]>([]);
  const [selected, setSelected] = useState<CardMarketData["points"][number] | null>(null);
  const visible = points.filter((p) => !hidden.includes(p.provider));
  const times = visible.map((p) => Date.parse(p.at)),
    values = visible.map((p) => Number(p.amount));
  const minX = Math.min(...times),
    maxX = Math.max(...times),
    minimum = Math.min(...values),
    maximum = Math.max(...values);
  const padding = Math.max((maximum - minimum) * 0.15, maximum * 0.05, 0.01),
    minY = Math.max(0, minimum - padding),
    maxY = maximum + padding;
  const x = (at: string) =>
    maxX === minX
      ? (70 + right) / 2
      : 70 + ((Date.parse(at) - minX) / (maxX - minX)) * (right - 70);
  const y = (amount: string) => 218 - ((Number(amount) - minY) / (maxY - minY)) * 190;
  const date = (at: number) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
      new Date(at),
    );
  return (
    <div className={styles.chart}>
      <div className={styles.chartLegend} aria-label="Price chart providers">
        {(Object.keys(CARD_PROVIDERS) as CardProvider[]).map((provider) => (
          <button
            key={provider}
            type="button"
            aria-pressed={!hidden.includes(provider)}
            style={{ "--series-color": CARD_PROVIDERS[provider].color } as CSSProperties}
            onClick={() => {
              setHidden((current) =>
                current.includes(provider)
                  ? current.filter((p) => p !== provider)
                  : [...current, provider],
              );
              setSelected(null);
            }}
          >
            <ProviderIcon provider={provider} />
            {CARD_PROVIDERS[provider].name}
          </button>
        ))}
      </div>
      {visible.length ? (
        <>
          <svg
            viewBox={`0 0 ${width} 260`}
            className={styles.chartSvg}
            role="img"
            aria-label="USD price history for the selected printing and finish"
          >
            {Array.from({ length: 5 }, (_, index) => {
              const amount = minY + ((maxY - minY) * index) / 4,
                cy = 218 - index * 47.5;
              return (
                <g key={index}>
                  <line x1="70" x2={right} y1={cy} y2={cy} className={styles.chartGrid} />
                  <text x="60" y={cy + 4} textAnchor="end">
                    {priceAmount(String(amount))}
                  </text>
                </g>
              );
            })}
            <text x="70" y="248">
              {date(minX)}
            </text>
            <text x={right} y="248" textAnchor="end">
              {date(maxX)}
            </text>
            {(Object.keys(CARD_PROVIDERS) as CardProvider[])
              .filter((p) => !hidden.includes(p))
              .map((provider) => {
                const series = visible
                  .filter((p) => p.provider === provider)
                  .sort((a, b) => a.at.localeCompare(b.at));
                return (
                  <g key={provider}>
                    <path
                      d={series
                        .map((p, i) => `${i ? "L" : "M"}${x(p.at)},${y(p.amount)}`)
                        .join(" ")}
                      fill="none"
                      stroke={CARD_PROVIDERS[provider].color}
                      strokeWidth="2.5"
                    />
                    {series.map((p) => (
                      <circle
                        key={p.at}
                        cx={x(p.at)}
                        cy={y(p.amount)}
                        r={series.length === 1 ? 5 : 3.5}
                        fill={CARD_PROVIDERS[provider].color}
                        tabIndex={0}
                        role="img"
                        aria-label={`${CARD_PROVIDERS[provider].name}: ${priceAmount(p.amount)}, ${p.at.slice(0, 10)}`}
                        onMouseEnter={() => setSelected(p)}
                        onFocus={() => setSelected(p)}
                      >
                        <title>
                          {`${CARD_PROVIDERS[provider].name} ${CARD_PROVIDERS[provider].type} · ${priceAmount(p.amount)} · ${p.at.slice(0, 10)} UTC`}
                        </title>
                      </circle>
                    ))}
                  </g>
                );
              })}
          </svg>
          <div className={styles.chartReadout} aria-live="polite">
            {selected
              ? `${selected.at.slice(0, 10)} · ${CARD_PROVIDERS[selected.provider].name} · ${priceAmount(selected.amount)}`
              : "USD · Provider observation dates (UTC)"}
          </div>
        </>
      ) : (
        <p className={styles.empty}>
          {points.length
            ? "Select a provider to show prices."
            : "No price history for this finish."}
        </p>
      )}
    </div>
  );
}
