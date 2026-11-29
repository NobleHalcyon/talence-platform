import Link from "next/link";

import {
  Badge,
  ButtonLink,
  DataTable,
  EmptyState,
  Panel,
  PriceDisplay,
  Section,
} from "@talence/ui";

import type { CatalogSearchItem, CatalogSetDetail } from "@/features/catalog/types";

import { CatalogFreshnessSummary } from "./catalog-results";
import styles from "./catalog.module.css";

function formatDate(value: string | null): string {
  if (!value) {
    return "Unavailable";
  }
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-US", {
        dateStyle: "long",
        timeZone: "UTC",
      }).format(date);
}

function label(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
}

function BackToCatalog({ href }: { href: string }) {
  return (
    <ButtonLink href={href} variant="quiet" size="small">
      ← Back to catalog
    </ButtonLink>
  );
}

function PrintingSelector({ printings, from }: { printings: CatalogSearchItem[]; from: string }) {
  if (printings.length === 0) {
    return (
      <EmptyState
        title="No active printings"
        message="This oracle identity is present, but no admitted-user printing is currently active."
      />
    );
  }

  return (
    <DataTable className={styles.detailTable} label="Printing selector">
      <table>
        <thead>
          <tr>
            <th scope="col">Set / number</th>
            <th scope="col">Language</th>
            <th scope="col">Rarity</th>
            <th scope="col">Finishes</th>
            <th scope="col">Estimate</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {printings.map((printing) => (
            <tr key={printing.printingId}>
              <td data-label="Set / number">
                {printing.set.code} #{printing.collectorNumber}
              </td>
              <td data-label="Language">{printing.language.toUpperCase()}</td>
              <td data-label="Rarity">
                {printing.rarity ? label(printing.rarity) : "Unavailable"}
              </td>
              <td data-label="Finishes">
                <span className={styles.finishList}>
                  {printing.finishes.map((finish) => (
                    <Badge key={finish}>{finish}</Badge>
                  ))}
                </span>
              </td>
              <td data-label="Estimate">
                <PriceDisplay observation={printing.bestPrice} />
              </td>
              <td data-label="Details">
                <Link
                  className={styles.primaryLink}
                  href={`/app/catalog/printings/${printing.printingId}?${new URLSearchParams({
                    from,
                  })}`}
                >
                  View card
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </DataTable>
  );
}

export function CatalogSetDetailView({
  detail,
  backHref,
  preview,
}: {
  detail: CatalogSetDetail;
  backHref: string;
  preview: boolean;
}) {
  return (
    <div className={styles.detailStack}>
      <BackToCatalog href={backHref} />
      <CatalogFreshnessSummary freshness={detail.catalog} preview={preview} />
      <Panel>
        <dl className={styles.definitionGrid}>
          <div>
            <dt>Code</dt>
            <dd>{detail.set.code}</dd>
          </div>
          <div>
            <dt>Set type</dt>
            <dd>{detail.set.setType ? label(detail.set.setType) : "Unavailable"}</dd>
          </div>
          <div>
            <dt>Released</dt>
            <dd>{formatDate(detail.set.releasedAt)}</dd>
          </div>
          <div>
            <dt>Provider</dt>
            <dd>{detail.set.sourceProvider}</dd>
          </div>
          <div>
            <dt>Printings</dt>
            <dd>{detail.totalCount ?? detail.set.cardCount ?? "Unavailable"}</dd>
          </div>
          <div>
            <dt>Medium</dt>
            <dd>{detail.set.digital ? "Digital" : "Physical"}</dd>
          </div>
        </dl>
      </Panel>
      <Section
        title="Printing sample"
        description="A bounded set sample is shown here; use the catalog filter for the complete cursor-paginated result."
        action={
          <ButtonLink
            href={`/app/catalog?${new URLSearchParams({ set: detail.set.code, view: "table" })}`}
            variant="secondary"
            size="small"
          >
            Browse all
          </ButtonLink>
        }
      >
        <PrintingSelector printings={detail.printings} from={backHref} />
      </Section>
    </div>
  );
}
