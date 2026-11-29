import type { SVGProps } from "react";

export type IconName =
  | "plus"
  | "star"
  | "lock"
  | "more-vertical"
  | "caret-up"
  | "caret-down"
  | "settings"
  | "table"
  | "grid"
  | "chart";

/** Decorative glyphs. Put the accessible label on the enclosing control or status. */
export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      aria-hidden="true"
      focusable="false"
    >
      {name === "plus" ? <path d="M12 5v14M5 12h14" /> : null}
      {name === "table" ? (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 10h18M3 15h18M9 4v16" />
        </>
      ) : null}
      {name === "grid" ? (
        <>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </>
      ) : null}
      {name === "chart" ? (
        <>
          <path d="M3 3v18h18M7 17v-5M12 17V7M17 17v-8" />
        </>
      ) : null}
      {name === "settings" ? (
        <>
          <path d="m9.5 3-.6 2.2-1.8 1L4.8 6 2.3 10l1.7 1.7v2L2.3 15l2.5 4 2.3-.4 1.8 1 .6 2.4h5l.6-2.4 1.8-1 2.3.4 2.5-4-1.7-1.3v-2L21.7 10l-2.5-4-2.3.2-1.8-1-.6-2.2Z" />
          <circle cx="12" cy="12.5" r="3.2" />
        </>
      ) : null}
      {name === "star" ? (
        <path
          d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1 6.3-5.6-3-5.6 3 1-6.3L2.9 9.6l6.3-.9Z"
          fill="currentColor"
        />
      ) : null}
      {name === "lock" ? (
        <>
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
        </>
      ) : null}
      {name === "more-vertical" ? (
        <g fill="currentColor" stroke="none">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </g>
      ) : null}
      {name === "caret-up" ? <path d="m6 15 6-7 6 7Z" fill="currentColor" stroke="none" /> : null}
      {name === "caret-down" ? <path d="m6 9 6 7 6-7Z" fill="currentColor" stroke="none" /> : null}
    </svg>
  );
}
