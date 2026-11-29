"use client";
/* eslint-disable @next/next/no-img-element -- Unmodified 20px provider favicons are served as local static assets. */
import { Tooltip } from "@talence/ui";
import {
  CARD_PROVIDERS,
  priceDirection,
  type CardProvider,
  type CardQuote,
} from "@/features/catalog/card-detail";
import styles from "./unified-card.module.css";

export function priceAmount(value: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));
}
export function priceTime(value: string): string {
  return (
    new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "UTC",
    }).format(new Date(value)) + " UTC"
  );
}
export function ProviderIcon({ provider }: { provider: CardProvider }) {
  return (
    <img
      className={styles.providerIcon}
      src={CARD_PROVIDERS[provider].icon}
      width={20}
      height={20}
      alt=""
      aria-hidden="true"
    />
  );
}
export function ProviderPrice({
  provider,
  quote,
  icon = true,
}: {
  provider: CardProvider;
  quote: CardQuote | null;
  icon?: boolean;
}) {
  const definition = CARD_PROVIDERS[provider],
    direction = priceDirection(quote);
  const name = `${definition.name} ${definition.type}`;
  return (
    <Tooltip
      align={
        !icon || provider === "scryfall" ? "end" : provider === "tcgplayer" ? "start" : "center"
      }
      content={
        <>
          <strong>{name}</strong>
          <br />
          {quote ? (
            <>
              Refreshed {priceTime(quote.refreshed_at)}
              <br />
              Observed{" "}
              {quote.date_only ? quote.observed_at.slice(0, 10) : priceTime(quote.observed_at)}
              {quote.previous_at && quote.previous_amount !== null ? (
                <>
                  <br />
                  Compared with {priceAmount(quote.previous_amount)} ·{" "}
                  {priceTime(quote.previous_at)}
                </>
              ) : null}
            </>
          ) : (
            "Price unavailable"
          )}
        </>
      }
    >
      <span
        className={styles.providerPrice}
        tabIndex={0}
        aria-label={`${name}: ${quote ? priceAmount(quote.amount) : "unavailable"}${direction ? `, ${direction}` : ""}`}
      >
        {icon ? <ProviderIcon provider={provider} /> : null}
        <span>{quote ? priceAmount(quote.amount) : "—"}</span>
        {direction ? (
          <span className={direction === "up" ? styles.up : styles.down} aria-hidden="true">
            {direction === "up" ? "↑" : "↓"}
          </span>
        ) : null}
      </span>
    </Tooltip>
  );
}
