import styles from "./service-indicator.module.css";

export function ServiceIndicator({ label, online }: { label: string; online: boolean | null }) {
  const state = online === null ? "Status unavailable" : online ? "Online" : "Offline";
  return (
    <span
      className={styles.indicator}
      role="status"
      aria-label={`${label}: ${state}`}
      title={`${label}: ${state}`}
    >
      <span
        className={`${styles.dot} ${online ? styles.online : styles.offline}`}
        aria-hidden="true"
      />
      <span aria-hidden="true">{label}</span>
    </span>
  );
}
