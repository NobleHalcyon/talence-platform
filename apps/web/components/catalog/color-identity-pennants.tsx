/* eslint-disable @next/next/no-img-element -- Supplied local SVG pennants need no image transformation. */
import styles from "./unified-card.module.css";

const COLORS = [
  ["W", "White"],
  ["U", "Blue"],
  ["B", "Black"],
  ["R", "Red"],
  ["G", "Green"],
] as const;

export function ColorIdentityPennants({ identity }: { identity: readonly string[] }) {
  const colors = COLORS.filter(([code]) => identity.includes(code));
  const pennants = colors.length ? colors : ([["C", "Colorless"]] as const);
  return (
    <ul className={styles.identityPennants} aria-label="Color identity">
      {pennants.map(([code, name]) => (
        <li key={code}>
          <img
            src={`/mana-identity/mana-identity-${code}.svg`}
            alt={name}
            title={name}
            width={40}
            height={55}
          />
        </li>
      ))}
    </ul>
  );
}
