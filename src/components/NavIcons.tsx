import React from "react";
import type { SectionId, ThemeId } from "../types";

/**
 * Official Nauvia Chakana Brand Mark provided by user
 */
export const NauviaLogoMark: React.FC<{ className?: string }> = ({ className = "w-9 h-9" }) => (
  <span
    className={`${className} inline-flex items-center justify-center shrink-0 rounded-[24%] shadow-xs overflow-hidden`}
    aria-hidden="true"
  >
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" className="w-full h-full">
      <rect width="100" height="100" rx="24" fill="#0b192c" />
      <path
        d="M38 14 H62 V26 H74 V38 H86 V62 H74 V74 H62 V86 H38 V74 H26 V62 H14 V38 H26 V26 H38 Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4.5"
        strokeLinejoin="miter"
      />
      <path
        d="M42 20 H58 V32 H68 V42 H80 V58 H68 V68 H58 V80 H42 V68 H32 V58 H20 V42 H32 V32 H42 Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeLinejoin="miter"
      />
      <circle cx="50" cy="50" r="13" fill="none" stroke="#d8f3ff" strokeWidth="3.5" />
      <circle cx="50" cy="50" r="6.5" fill="#18d8ff" />
    </svg>
  </span>
);

/**
 * Bespoke Duotone Section Icons — soft tinted layer + crisp 1.75px architectural stroke
 */
export const SectionDuotoneIcon: React.FC<{
  section: SectionId;
  className?: string;
  active?: boolean;
}> = ({ section, className = "w-[18px] h-[18px]", active = false }) => {
  const fillOpacity = active ? 0.28 : 0.16;

  switch (section) {
    case "today":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 17.5h16M7 17.5a5 5 0 0 1 10 0"
            fill="currentColor"
            fillOpacity={fillOpacity}
          />
          <path
            d="M12 4.5v2.2M5.6 8.2l1.6 1.6M18.4 8.2l-1.6 1.6M4 17.5h16M7 17.5a5 5 0 0 1 10 0M6.5 20.5h11"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "courses":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4.5 6.5A2.5 2.5 0 0 1 7 4h11.5v15H7a2.5 2.5 0 0 0-2.5 2.5V6.5Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
          />
          <path
            d="M4.5 6.5A2.5 2.5 0 0 1 7 4h12v14.5H7a2.5 2.5 0 0 0-2.5 2M4.5 6.5v12.5A2 2 0 0 0 6.5 21H19"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 4v6l2-1.3L16.5 10V4"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "curriculum":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="4.5" width="6" height="5" rx="1.5" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="14.5" y="4.5" width="6" height="5" rx="1.5" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="14.5" y="14.5" width="6" height="5" rx="1.5" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="3.5" y="4.5" width="6" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
          <rect x="14.5" y="4.5" width="6" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
          <rect x="14.5" y="14.5" width="6" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M9.5 7h5M6.5 9.5V17h8"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "expenses":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect
            x="3.5"
            y="6"
            width="17"
            height="13"
            rx="3.5"
            fill="currentColor"
            fillOpacity={fillOpacity}
          />
          <rect
            x="3.5"
            y="6"
            width="17"
            height="13"
            rx="3.5"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <path
            d="M15.5 11h5v4h-5a2 2 0 0 1 0-4Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="15.8" cy="13" r="0.9" fill="currentColor" />
          <path d="M7 6V5a2 2 0 0 1 2-2h7" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      );
    case "schedule":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4.5" width="7" height="6.5" rx="2" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="13" y="13" width="7" height="6.5" rx="2" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="4" y="4.5" width="7" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.75" />
          <rect x="13" y="4.5" width="7" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.75" />
          <rect x="4" y="13" width="7" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.75" />
          <rect x="13" y="13" width="7" height="6.5" rx="2" stroke="currentColor" strokeWidth="1.75" />
        </svg>
      );
    case "exams":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity={fillOpacity} />
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.75" />
          <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.65" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
        </svg>
      );
    case "tasks":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="4" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="4" y="4" width="16" height="16" rx="4" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M8.5 12.2l2.3 2.3 4.8-5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "todos":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="3.5" width="16" height="17" rx="3.5" fill="currentColor" fillOpacity={fillOpacity} />
          <rect x="4" y="3.5" width="16" height="17" rx="3.5" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M8 9.2l1.2 1.2 2.3-2.3M13.5 9.2H16.5M8 14.8l1.2 1.2 2.3-2.3M13.5 14.8H16.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "calendar":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 9.5h16V17a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9.5Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
          />
          <rect x="4" y="5.5" width="16" height="14.5" rx="3" stroke="currentColor" strokeWidth="1.75" />
          <path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <circle cx="9" cy="14" r="1" fill="currentColor" />
          <circle cx="12" cy="14" r="1" fill="currentColor" />
          <circle cx="15" cy="14" r="1" fill="currentColor" />
        </svg>
      );
    case "birthdays":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 13h14v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
          />
          <rect x="4.5" y="12.5" width="15" height="7.5" rx="2.2" stroke="currentColor" strokeWidth="1.75" />
          <path d="M4.5 15.8c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 6 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M12 12.5V8.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M12 4.2c1.1 1.1 1.4 2.1.6 3a.9.9 0 0 1-1.2 0c-.8-.9-.5-1.9.6-3Z" fill="currentColor" />
        </svg>
      );
    case "body":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="3.5" y="8.5" width="3" height="7" rx="1.2" fill="currentColor" fillOpacity={fillOpacity} stroke="currentColor" strokeWidth="1.75" />
          <rect x="17.5" y="8.5" width="3" height="7" rx="1.2" fill="currentColor" fillOpacity={fillOpacity} stroke="currentColor" strokeWidth="1.75" />
          <rect x="6.5" y="6.5" width="2.5" height="11" rx="1.1" stroke="currentColor" strokeWidth="1.75" />
          <rect x="15" y="6.5" width="2.5" height="11" rx="1.1" stroke="currentColor" strokeWidth="1.75" />
          <path d="M9 12h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "sports":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M7 5h10v5.5a5 5 0 0 1-10 0V5Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M7 7H4.5a2 2 0 0 0 0 4H7M17 7h2.5a2 2 0 0 1 0 4H17M12 15.5V19M8.5 19.5h7"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "goals":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6 4.5h11.5l-2.4 4.25 2.4 4.25H6V4.5Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M6 4v16"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
    case "health":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 20s-7.5-4.7-7.5-10.2A4.4 4.4 0 0 1 12 6.8a4.4 4.4 0 0 1 7.5 3C19.5 15.3 12 20 12 20Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M7.8 12.2h2.4l1.2-2.4 1.6 4.4 1.1-2h2.1"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "notes":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5.5 4.5h13a1.5 1.5 0 0 1 1.5 1.5v8.5L15 19.5H5.5A1.5 1.5 0 0 1 4 18V6a1.5 1.5 0 0 1 1.5-1.5Z"
            fill="currentColor"
            fillOpacity={fillOpacity}
          />
          <path
            d="M5.5 4.5h13A1.5 1.5 0 0 1 20 6v8.5L15 19.5H5.5A1.5 1.5 0 0 1 4 18V6a1.5 1.5 0 0 1 1.5-1.5Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M15 19.5v-4a1 1 0 0 1 1-1h4M8 9.2h8M8 12.8h5"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "settings":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="9" cy="8.5" r="2.5" fill="currentColor" fillOpacity={fillOpacity} stroke="currentColor" strokeWidth="1.75" />
          <circle cx="15" cy="15.5" r="2.5" fill="currentColor" fillOpacity={fillOpacity} stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M4 8.5h2.5M11.5 8.5H20M4 15.5h8.5M17.5 15.5H20"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};

/**
 * Distinct crafted icons for the 4 color themes — featuring a real folded cotton paper sheet for "papel"
 */
export const ThemeIcon: React.FC<{ theme: ThemeId; className?: string }> = ({
  theme,
  className = "w-4 h-4",
}) => {
  switch (theme) {
    case "nauvia":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
    case "papel":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6.5 3.5h8l4 4v13a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 20.5V5a1.5 1.5 0 0 1 1.5-1.5Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path d="M14.5 3.5V8H19" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
          <path d="M8.5 12h7M8.5 15.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "negro":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M19.2 14.8A7.6 7.6 0 0 1 9.2 4.8a7.6 7.6 0 1 0 10 10Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "azul":
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M18.8 14.5A7.2 7.2 0 0 1 9.5 5.2a7.2 7.2 0 1 0 9.3 9.3Z"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 4.5v3M16 6h3"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};

/**
 * Soft sculpted squircle badge for KPI / section icons
 */
export const IconTile: React.FC<{
  children: React.ReactNode;
  tone?: "accent" | "success" | "warning" | "danger" | "neutral";
  size?: "sm" | "md";
}> = ({ children, tone = "accent", size = "md" }) => {
  const toneClasses =
    tone === "success"
      ? "bg-[var(--success-bg)] text-[var(--success)] border-[var(--success)]/18"
      : tone === "warning"
      ? "bg-[var(--warning-bg)] text-[var(--warning)] border-[var(--warning)]/18"
      : tone === "danger"
      ? "bg-[var(--danger-bg)] text-[var(--danger)] border-[var(--danger)]/18"
      : tone === "neutral"
      ? "bg-[var(--surface-alt)] text-[var(--text-muted)] border-[var(--border)]"
      : "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/18";

  const sizeClasses = size === "sm" ? "w-8 h-8 rounded-[9px]" : "w-9 h-9 rounded-[10px]";

  return (
    <span className={`${sizeClasses} ${toneClasses} border inline-flex items-center justify-center shrink-0`}>
      {children}
    </span>
  );
};
