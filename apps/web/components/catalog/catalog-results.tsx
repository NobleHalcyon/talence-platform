import { randomUUID } from "node:crypto";
import { Badge, Button, ButtonLink, Select } from "@talence/ui";
import { catalogHref, catalogQueryToSearchParams } from "@/features/catalog/query";
import type {
  CatalogFreshness,
  CatalogDeckOption,
  CatalogSearchQuery,
  CatalogSearchResult,
} from "@/features/catalog/types";
import { CatalogInfiniteResults } from "./catalog-infinite-results";
import styles from "./catalog.module.css";

function formatInstant(value: string | null): string {
  if (!value) {
    return "Unavailable";
  }
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(instant);
}

export function CatalogFreshnessSummary({
  freshness,
  preview = false,
}: {
  freshness: CatalogFreshness;
  preview?: boolean;
}) {
  return (
    <div className={styles.freshness} aria-label="Catalog freshness">
      <span>
        Catalog {freshness.version ?? "version unavailable"} · provider observed{" "}
        <time dateTime={freshness.sourceObservedAt ?? undefined}>
          {formatInstant(freshness.sourceObservedAt)} UTC
        </time>
      </span>
      {freshness.ingestedAt ? (
        <span>
          Ingested{" "}
          <time dateTime={freshness.ingestedAt}>{formatInstant(freshness.ingestedAt)} UTC</time>
        </span>
      ) : null}
      {preview ? <Badge tone="information">Deterministic preview data</Badge> : null}
    </div>
  );
}

function CatalogViewToggle({ query }: { query: CatalogSearchQuery }) {
  const preserved = catalogQueryToSearchParams(query, { cursor: null });
  preserved.delete("sort");
  preserved.delete("sort_dir");
  return (
    <div className={styles.resultActions}>
      <form action="/app/catalog" method="get" className={styles.sortControl}>
        {Array.from(preserved.entries()).map(([name, value]) => (
          <input type="hidden" name={name} value={value} key={`${name}-${value}`} />
        ))}
        <label htmlFor="catalog-sort">Sort</label>
        <Select id="catalog-sort" name="sort" defaultValue={query.sort}>
          <option value="name">Name</option>
          <option value="mana_value">Mana Value</option>
          <option value="latest_printing">Latest Printing Date</option>
          <option value="first_printing">First Printing Date</option>
          <option value="price">Price</option>
        </Select>
        <label htmlFor="catalog-sort-direction">Direction</label>
        <Select id="catalog-sort-direction" name="sort_dir" defaultValue={query.sortDirection}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </Select>
        <Button type="submit" size="small" variant="secondary">
          Apply sort
        </Button>
      </form>
      <div className={styles.viewToggle} role="group" aria-label="Catalog result view">
        {(["grid", "table"] as const).map((view) => {
          const selected = query.view === view;
          const returnTo = catalogHref(query, { cursor: null, view });
          return (
            <ButtonLink
              href={returnTo}
              size="small"
              variant={selected ? "primary" : "secondary"}
              aria-current={selected ? "page" : undefined}
              key={view}
            >
              {view === "table" ? "Table" : "Grid"}
            </ButtonLink>
          );
        })}
      </div>
    </div>
  );
}

export function CatalogResults({
  query,
  result,
  preview,
  deckOptions = [],
  browseScope,
}: {
  query: CatalogSearchQuery;
  result: CatalogSearchResult;
  preview: boolean;
  deckOptions?: CatalogDeckOption[];
  browseScope?: string;
}) {
  const attemptSeed = randomUUID();
  const scope = browseScope ?? (preview ? "preview" : null);
  const cacheKey = scope ? `${scope}:${catalogHref(query)}` : null;
  return (
    <CatalogInfiniteResults
      key={attemptSeed}
      query={query}
      initialResult={result}
      cacheKey={cacheKey}
      deckOptions={deckOptions}
      attemptSeed={attemptSeed}
      occurredAt={new Date().toISOString()}
      toolbar={<CatalogViewToggle query={query} />}
    />
  );
}
