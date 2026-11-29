import { Button, ButtonLink, DataTable, FormField, Panel, Select, TextInput } from "@talence/ui";
import {
  PRICE_FEEDS,
  PRICE_KINDS,
  PRICE_MARKETS,
  priceHistoryHref,
  type HistoricalPrice,
  type PriceHistoryFilters,
} from "@/features/pricing/history";
import styles from "./price-history.module.css";

export function PriceHistory({
  printingId,
  rows,
  filters,
}: {
  printingId: string;
  rows: HistoricalPrice[];
  filters: PriceHistoryFilters;
}) {
  const path = `/app/catalog/printings/${printingId}/prices`;
  const visible = rows.slice(0, 50);
  return (
    <div className={styles.page}>
      <form action={path} aria-label="Filter price history" className={styles.filters}>
        {(
          [
            ["feed", "Feed", PRICE_FEEDS],
            ["market", "Market", PRICE_MARKETS],
            ["kind", "Price type", PRICE_KINDS],
            ["finish", "Finish", { nonfoil: "Nonfoil", foil: "Foil", etched: "Etched" }],
            ["currency", "Currency", { USD: "USD", EUR: "EUR", TIX: "TIX" }],
          ] as const
        ).map(([key, label, options]) => (
          <FormField key={key} inputId={`prices-${key}`} label={label}>
            <Select name={key} defaultValue={filters[key]}>
              <option value="">All</option>
              {Object.entries(options).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </Select>
          </FormField>
        ))}
        <FormField label="From (UTC)" inputId="prices-from">
          <TextInput name="from" type="date" defaultValue={filters.from} />
        </FormField>
        <div className={styles.actions}>
          <Button type="submit">Apply</Button>
          <ButtonLink variant="secondary" href={path}>
            Clear
          </ButtonLink>
        </div>
      </form>
      {visible.length ? (
        <DataTable label="Price observations" mobileLayout="stack">
          <table>
            <thead>
              <tr>
                <th scope="col">Observed (UTC)</th>
                <th scope="col">Source</th>
                <th scope="col">Price type</th>
                <th scope="col">Finish</th>
                <th scope="col">Price</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  <td data-label="Observed (UTC)">
                    <time dateTime={row.observed_at} title={`Ingested ${row.ingested_at}`}>
                      {new Intl.DateTimeFormat("en-US", {
                        dateStyle: "medium",
                        ...(row.date_only ? {} : { timeStyle: "short" as const }),
                        timeZone: "UTC",
                      }).format(new Date(row.observed_at))}
                    </time>
                  </td>
                  <td data-label="Source">
                    <span>
                      {PRICE_MARKETS[row.market] ?? row.market}
                      <span className={styles.feed}>via {PRICE_FEEDS[row.feed]}</span>
                    </span>
                  </td>
                  <td data-label="Price type">{PRICE_KINDS[row.price_kind]}</td>
                  <td data-label="Finish" className={styles.finish}>
                    {row.finish}
                  </td>
                  <td data-label="Price" className={styles.amount}>
                    {new Intl.NumberFormat("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 4,
                    }).format(Number(row.amount))}{" "}
                    {row.currency}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
      ) : (
        <Panel>No price observations match.</Panel>
      )}
      <nav className={styles.actions} aria-label="Price history pages">
        {filters.before ? (
          <ButtonLink variant="secondary" href={priceHistoryHref(printingId, filters)}>
            Latest
          </ButtonLink>
        ) : null}
        {rows.length > 50 ? (
          <ButtonLink
            variant="secondary"
            href={priceHistoryHref(printingId, filters, visible.at(-1)!.id)}
          >
            Older
          </ButtonLink>
        ) : null}
      </nav>
    </div>
  );
}
