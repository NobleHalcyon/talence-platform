"use client";
/* eslint-disable @next/next/no-img-element -- Provider art and cached mana/set assets intentionally bypass image transformation. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { ButtonLink, CardImage, DataTable, Panel, Select, SegmentedControl } from "@talence/ui";
import { AddToCollection } from "@/components/collections/add-to-collection";
import {
  CARD_PROVIDERS,
  cardDetailHref,
  cardGradient,
  cardVariantLabel,
  languageName,
  type CardProvider,
  type CardFinish,
  type UnifiedCardDetail,
  type CardMarketData,
  type CardPriceRow,
} from "@/features/catalog/card-detail";
import { ProviderPrice } from "./provider-price";
import { CardPriceChart } from "./card-price-chart";
import { CardLegalities } from "./card-legalities";
import { ColorIdentityPennants } from "./color-identity-pennants";
import { PrintingPriceRow } from "./printing-price-row";
import styles from "./unified-card.module.css";

function ManaText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\{[^}]+\})/g)
        .map((part, i) =>
          /^\{[0-9WUBRGCSPXYZTQE/]+\}$/.test(part) ? (
            <img
              key={i}
              className={styles.manaSymbol}
              src={`/api/catalog/assets/mana/${encodeURIComponent(part.slice(1, -1).replaceAll("/", ""))}`}
              alt={part}
            />
          ) : (
            part
          ),
        )}
    </>
  );
}
function label(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function UnifiedCardView({
  detail,
  market,
  priceRows,
  backHref,
  finish,
  days,
  offset,
  attemptId,
  occurredAt,
  marketError,
  pricesError,
}: {
  detail: UnifiedCardDetail;
  market: CardMarketData | null;
  priceRows: CardPriceRow[];
  backHref: string;
  finish: CardFinish;
  days: number;
  offset: number;
  attemptId: string;
  occurredAt: string;
  marketError?: boolean;
  pricesError?: boolean;
}) {
  const router = useRouter();
  const [faceIndex, setFaceIndex] = useState(0),
    [textView, setTextView] = useState<"printed" | "oracle">("oracle");
  const printing = detail.printing,
    face = printing.faces[faceIndex] ?? printing.faces[0];
  const printed = detail.printed.find((f) => f.faceIndex === faceIndex);
  const printedAvailable = printed?.typeLine != null && printed?.text != null;
  const activeTextView = textView === "printed" && printedAvailable ? "printed" : "oracle";
  const parameters = { finish, days: String(days) };
  const href = (extras: Record<string, string> = {}) =>
    cardDetailHref(printing.printingId, backHref, { ...parameters, ...extras });
  const changePrinting = (id: string) =>
    router.push(cardDetailHref(id, backHref, { finish, days: String(days) }));
  const variants = detail.variants.filter((p) => p.collector_number === printing.collectorNumber);
  const languages = [...new Set(variants.map((p) => p.language))];
  const numbers = [...new Set(detail.variants.map((p) => p.collector_number))];
  const type = printing.typeLine ?? "";
  return (
    <div
      className={`${styles.canvas} ${printing.colorIdentity.length > 1 ? styles.multicolor : ""} ${type.includes("Artifact") ? styles.artifact : ""} ${type.includes("Enchantment") ? styles.enchantment : ""}`}
      style={{ "--card-gradient": cardGradient(printing.colorIdentity) } as CSSProperties}
    >
      <div className={styles.background} aria-hidden="true">
        {face?.artCropUri ? (
          <img
            key={face.artCropUri}
            className={styles.backgroundArt}
            src={face.artCropUri}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        ) : null}
        <div className={styles.identityGradient} />
      </div>
      <div className={styles.page}>
        <Panel className={styles.cardSurface}>
          <header className={styles.header}>
            <ColorIdentityPennants identity={printing.colorIdentity} />
            <ButtonLink className={styles.backLink} href={backHref} variant="quiet" size="small">
              ← Back to catalog
            </ButtonLink>
            <h1>{printing.oracleName}</h1>
            <div className={styles.selectionRow}>
              <div className={styles.selectors}>
                <div className={styles.setSelector}>
                  <img
                    src={`/api/catalog/assets/set/${printing.set.code.toLowerCase()}`}
                    width={14}
                    height={14}
                    alt=""
                    ref={(element) => {
                      // A failed cached request can finish before React attaches onError.
                      if (element?.complete && !element.naturalWidth)
                        element.src = "/brand/talence-emblem-gold.svg";
                    }}
                    onError={(event) => {
                      if (!event.currentTarget.src.endsWith("/brand/talence-emblem-gold.svg"))
                        event.currentTarget.src = "/brand/talence-emblem-gold.svg";
                    }}
                  />
                  <Select
                    aria-label="Set"
                    title={printing.set.name}
                    value={printing.set.code}
                    onChange={(event) => {
                      if (printing.cardId)
                        router.push(
                          `/app/catalog/cards/${printing.cardId}?${new URLSearchParams({ from: backHref, set: event.target.value, lang: printing.language, finish })}`,
                        );
                    }}
                  >
                    {detail.sets.map((set) => (
                      <option key={set.id} value={set.code}>
                        {set.name}
                      </option>
                    ))}
                  </Select>
                </div>
                {numbers.length > 1 ? (
                  <Select
                    className={`${styles.pill} ${styles.numberSelector}`}
                    aria-label="Collector number"
                    value={printing.collectorNumber}
                    title={cardVariantLabel(
                      detail.variants.find((p) => p.id === printing.printingId)!,
                    )}
                    onChange={(event) => {
                      const choices = detail.variants.filter(
                        (p) => p.collector_number === event.target.value,
                      );
                      const next =
                        choices.find((p) => p.language === printing.language) ??
                        choices.find((p) => p.language === "en") ??
                        choices[0];
                      if (next) changePrinting(next.id);
                    }}
                  >
                    {numbers
                      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
                      .map((number) => {
                        const matches = detail.variants.filter(
                          (p) => p.collector_number === number,
                        );
                        const variant =
                          matches.find((p) => p.language === printing.language) ??
                          matches.find((p) => p.language === "en") ??
                          matches[0]!;
                        return (
                          <option key={number} value={number}>
                            {cardVariantLabel(variant)}
                          </option>
                        );
                      })}
                  </Select>
                ) : null}
                <Select
                  className={`${styles.pill} ${styles.languageSelector}`}
                  aria-label="Language"
                  title={languageName(printing.language)}
                  value={printing.language}
                  onChange={(event) => {
                    const next = variants.find((p) => p.language === event.target.value);
                    if (next) changePrinting(next.id);
                  }}
                >
                  {languages.map((language) => (
                    <option key={language} value={language}>
                      {languageName(language)}
                    </option>
                  ))}
                </Select>
                <SegmentedControl
                  label="Pricing finish"
                  size="compact"
                  value={finish}
                  options={(
                    [
                      "nonfoil",
                      "foil",
                      ...(printing.finishes.includes("etched") ? ["etched"] : []),
                    ] as CardFinish[]
                  ).map((value) => ({
                    value,
                    label: value === "nonfoil" ? "Nonfoil" : label(value),
                    disabled: !printing.finishes.includes(value),
                  }))}
                  onChange={(value) => router.push(href({ finish: value }), { scroll: false })}
                />
              </div>
              <div className={styles.headerPrices} aria-label={`${label(finish)} prices in USD`}>
                {(Object.keys(CARD_PROVIDERS) as CardProvider[]).map((provider) => (
                  <ProviderPrice
                    key={provider}
                    provider={provider}
                    quote={market?.prices[provider] ?? null}
                  />
                ))}
              </div>
            </div>
            {marketError ? (
              <p role="status" className={styles.empty}>
                Prices are temporarily unavailable.
              </p>
            ) : null}
          </header>
          <hr className={styles.headerDivider} />
          <div className={styles.hero}>
            <div className={styles.imageColumn}>
              <CardImage
                unframed
                alt={`${printing.name} card image`}
                faceIndex={faceIndex}
                onFaceChange={setFaceIndex}
                faces={printing.faces.map((f) => ({
                  src: f.imagePngUri ?? f.imageLargeUri ?? f.imageNormalUri ?? f.imageSmallUri,
                  alt: f.name,
                  label: f.name,
                }))}
              />
              <AddToCollection
                printingId={printing.printingId}
                name={printing.name}
                finishes={printing.finishes}
                attemptId={attemptId}
                occurredAt={occurredAt}
              />
            </div>
            <div className={styles.information}>
              <SegmentedControl
                className={styles.textToggle}
                label="Card text view"
                value={activeTextView}
                options={[
                  {
                    value: "printed",
                    label: "Printed",
                    disabled: !printedAvailable,
                    title: !printedAvailable
                      ? "Original printed wording is not available for this printing."
                      : printed?.sourceCollectorNumber
                        ? `Original wording from linked same-art printing #${printed.sourceCollectorNumber}.`
                        : undefined,
                  },
                  { value: "oracle", label: "Oracle" },
                ]}
                onChange={setTextView}
              />
              <div className={styles.textColumns} data-view={activeTextView}>
                {(["printed", "oracle"] as const).map((view) => {
                  const isPrinted = view === "printed",
                    name = isPrinted
                      ? (printed?.name ?? printing.printedName ?? face?.name ?? printing.name)
                      : (face?.name ?? printing.oracleName);
                  const mana = isPrinted
                    ? (printed?.manaCost ?? face?.manaCost ?? printing.manaCost)
                    : (face?.manaCost ?? printing.manaCost);
                  const rules = isPrinted
                    ? printed?.text
                    : (face?.oracleText ?? printing.oracleText);
                  return (
                    <section
                      key={view}
                      className={styles.textColumn}
                      data-text={view}
                      hidden={view !== activeTextView}
                      aria-label={`${label(view)} card text`}
                    >
                      <h2>{name}</h2>
                      <dl className={styles.manaFacts}>
                        <div>
                          <dt>Mana cost</dt>
                          <dd>{mana ? <ManaText text={mana} /> : "—"}</dd>
                        </div>
                        <div>
                          <dt>Mana value</dt>
                          <dd>
                            {(isPrinted ? printed?.manaValue : null) ?? printing.manaValue ?? "—"}
                          </dd>
                        </div>
                      </dl>
                      <p className={styles.typeLine}>
                        {isPrinted
                          ? (printed?.typeLine ?? "Printed type unavailable.")
                          : (face?.typeLine ?? printing.typeLine ?? "—")}
                      </p>
                      <div className={styles.rulesText}>
                        {rules !== null && rules !== undefined ? (
                          <ManaText text={rules} />
                        ) : isPrinted ? (
                          "Printed wording unavailable."
                        ) : (
                          "Oracle text unavailable."
                        )}
                      </div>
                      {!isPrinted &&
                      (face?.power || face?.toughness || face?.loyalty || face?.defense) ? (
                        <p className={styles.characteristics}>
                          {face.power || face.toughness
                            ? `${face.power ?? "—"} / ${face.toughness ?? "—"}`
                            : face.loyalty
                              ? `Loyalty ${face.loyalty}`
                              : `Defense ${face.defense}`}
                        </p>
                      ) : null}
                    </section>
                  );
                })}
              </div>
              <section className={styles.legalitySection} aria-label="Legalities">
                <CardLegalities legalities={detail.legalities} />
                {!detail.legalities.length ? (
                  <p className={styles.empty}>No legality data.</p>
                ) : null}
              </section>
            </div>
          </div>
        </Panel>
        {detail.rulings.length ? (
          <Panel className={styles.gamePanel}>
            <h2>Rulings</h2>
            <ol className={styles.rulings}>
              {detail.rulings.map((ruling, i) => (
                <li key={`${ruling.date}-${i}`}>
                  <time dateTime={ruling.date}>{ruling.date}</time>
                  <p>
                    <ManaText text={ruling.text} />
                  </p>
                </li>
              ))}
            </ol>
          </Panel>
        ) : null}
        <Panel className={styles.pricePanel}>
          <div className={styles.sectionHeading}>
            <h2>Price history</h2>
            <div className={styles.historyControls}>
              <Select
                className={styles.pill}
                aria-label="History range"
                value={days}
                onChange={(event) => router.push(href({ days: event.target.value }))}
              >
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={365}>1 year</option>
              </Select>
            </div>
          </div>
          {market?.english_history ? (
            <p className={styles.caveat}>
              {market.history_printing_id
                ? "History uses the English printing with the same set and collector number."
                : "No matching English printing is available for price history."}
            </p>
          ) : null}
          <CardPriceChart
            key={`${printing.printingId}-${finish}-${days}`}
            points={market?.points ?? []}
          />
          <Link
            className={styles.observationsLink}
            href={`/app/catalog/printings/${printing.printingId}/prices`}
          >
            All observations
          </Link>
        </Panel>
        <Panel className={styles.pricePanel} id="all-prices">
          <h2>All prices</h2>
          {pricesError ? (
            <p role="status">Printing prices are temporarily unavailable.</p>
          ) : (
            <>
              <DataTable
                label="All printing prices"
                mobileLayout="stack"
                className={styles.allPrices}
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        "Set name",
                        "Set code",
                        "Collector’s number",
                        "Language",
                        "Rarity",
                        "Finish",
                        "TCGplayer",
                        "Card Kingdom",
                        "Scryfall",
                      ].map((text) => (
                        <th key={text} scope="col">
                          {text}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {priceRows.slice(0, 50).map((row) => (
                      <PrintingPriceRow
                        key={`${row.id}-${row.finish}`}
                        row={row}
                        current={row.id === printing.printingId && row.finish === finish}
                        backHref={backHref}
                        days={days}
                      />
                    ))}
                  </tbody>
                </table>
              </DataTable>
              <nav className={styles.pagination} aria-label="Printing price pages">
                {offset > 0 ? (
                  <ButtonLink
                    variant="secondary"
                    size="small"
                    href={`${href({ pricesPage: String(offset / 50) })}#all-prices`}
                  >
                    Previous
                  </ButtonLink>
                ) : null}
                {priceRows.length > 50 ? (
                  <ButtonLink
                    variant="secondary"
                    size="small"
                    href={`${href({ pricesPage: String(offset / 50 + 2) })}#all-prices`}
                  >
                    Next
                  </ButtonLink>
                ) : null}
              </nav>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
