"use client";

import { useRef, type CSSProperties } from "react";
import styles from "./primitives.module.css";

export interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean; title?: string }[];
  onChange: (value: T) => void;
  className?: string;
  size?: "default" | "compact";
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  size = "default",
}: SegmentedControlProps<T>) {
  const group = useRef<HTMLDivElement>(null);
  const selected = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      data-size={size}
      className={`${styles.segmentedControl} ${className ?? ""}`}
      style={{ "--segment-count": options.length, "--segment-index": selected } as CSSProperties}
    >
      <span className={styles.segmentedThumb} aria-hidden="true" />
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          disabled={option.disabled}
          title={option.title}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => {
            const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
            let next: number | undefined;
            if (event.key === "Home") next = enabled[0];
            else if (event.key === "End") next = enabled.at(-1);
            else if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) {
              const direction = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1;
              next =
                enabled[(enabled.indexOf(index) + direction + enabled.length) % enabled.length];
            }
            if (next !== undefined) {
              event.preventDefault();
              onChange(options[next]!.value);
              group.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
            }
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
