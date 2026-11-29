import { Tooltip } from "@talence/ui";
import type { CatalogLegality } from "@/features/catalog/types";
import styles from "./unified-card.module.css";

const formats: Record<string, string> = {
  competitivebrawl: "Competitive Brawl",
  historicbrawl: "Historic Brawl",
  oldschool: "Old School",
  paupercommander: "Pauper Commander",
  predh: "PreDH",
  standardbrawl: "Standard Brawl",
  timeless: "Timeless",
};
export function CardLegalities({ legalities }: { legalities: CatalogLegality[] }) {
  return (
    <ul className={styles.legalities} aria-label="Format legalities">
      {legalities.map(({ formatCode, legality }) => {
        const name = formats[formatCode] ?? formatCode.replace(/\b\w/g, (c) => c.toUpperCase());
        const status = legality.replaceAll("_", " ");
        return (
          <li key={formatCode}>
            <Tooltip content={status.charAt(0).toUpperCase() + status.slice(1)}>
              <span
                className={styles.legality}
                data-legality={legality}
                tabIndex={0}
                aria-label={`${name}: ${status}`}
              >
                <span>{name}</span>
              </span>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}
