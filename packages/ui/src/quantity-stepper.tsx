"use client";

import styles from "./primitives.module.css";

export interface QuantityStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label?: string;
  disabled?: boolean;
  orientation?: "horizontal" | "vertical";
}

export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  label = "Quantity",
  disabled = false,
  orientation = "horizontal",
}: QuantityStepperProps) {
  const firstIncreases = orientation === "vertical";
  const button = (increase: boolean) => (
    <button
      className={styles.quantityButton}
      type="button"
      aria-label={`${increase ? "Increase" : "Decrease"} ${label.toLowerCase()}`}
      disabled={disabled || (increase ? value >= max : value <= min)}
      onClick={() => onChange(increase ? Math.min(max, value + 1) : Math.max(min, value - 1))}
    >
      {increase ? "+" : "−"}
    </button>
  );
  return (
    <div
      className={`${styles.quantity} ${firstIncreases ? styles.quantityVertical : ""}`}
      role="group"
      aria-label={label}
      aria-disabled={disabled || undefined}
    >
      {button(firstIncreases)}
      <input
        className={styles.quantityValue}
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={value}
        readOnly
        disabled={disabled}
      />
      {button(!firstIncreases)}
    </div>
  );
}
