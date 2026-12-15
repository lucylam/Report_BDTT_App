"use client";

import { useId } from "react";
import { cn } from "@/lib/ui";

export type XuongModuleIconSize = "sm" | "md" | "lg";

export interface XuongModuleIconProps {
  readonly moduleKey: string;
  readonly size?: XuongModuleIconSize;
  readonly disabled?: boolean;
  readonly className?: string;
}

const SIZE_CLASSES: Readonly<Record<XuongModuleIconSize, string>> = {
  sm: "h-10 w-10 rounded-[12px]",
  md: "h-14 w-14 rounded-[16px]",
  lg: "h-[62px] w-[62px] rounded-[19px]"
};

const GEAR_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

interface ThemeRefs {
  readonly forest: string;
  readonly mint: string;
  readonly glassFill: string;
  readonly glassSoft: string;
  readonly mintGlow: string;
  readonly darkShadow: string;
  readonly lightShadow: string;
}

const renderLightGlyph = (moduleKey: string, r: ThemeRefs): React.ReactElement => {
  switch (moduleKey) {
    case "weekly":
      return (
        <g filter={r.lightShadow}>
          <rect fill={r.forest} height="13" rx="3" width="8.5" x="15" y="34" />
          <rect fill={r.forest} height="19" rx="3" width="8.5" x="27.5" y="28" />
          <rect fill={r.forest} height="25.5" rx="3" width="8.5" x="40" y="21.5" />
          <path
            d="M16.5 27.5 L27 20.5 L34 22.8 L46 14.8"
            fill="none"
            stroke={r.forest}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.8"
          />
          <circle cx="46.5" cy="14.5" fill={r.mint} r="3.6" />
        </g>
      );

    case "people":
      return (
        <g filter={r.lightShadow}>
          <circle cx="24" cy="24" fill={r.forest} r="5.5" />
          <path d="M13.5 41.5 C13.5 34.8 18 31.5 24 31.5 C27.8 31.5 30.8 32.8 32.5 35.4 V41.5 Z" fill={r.forest} />
          <circle cx="36.5" cy="23" fill={r.forest} r="6.6" />
          <path d="M23.5 45 C23.5 36.2 28.8 32.4 36.5 32.4 C43.8 32.4 49 36.2 49 45 Z" fill={r.forest} />
          <circle cx="46" cy="43.5" fill={r.mint} r="5.5" stroke="#ffffff" strokeWidth="1.5" />
        </g>
      );

    case "leave":
      return (
        <g filter={r.lightShadow}>
          <rect fill="#ffffff" height="30" rx="6.5" stroke={r.forest} strokeWidth="2.2" width="32" x="14" y="17.5" />
          <path d="M14 24 C14 20.4 16.9 17.5 20.5 17.5 H39.5 C43.1 17.5 46 20.4 46 24 V26.5 H14 Z" fill={r.forest} />
          <rect fill={r.forest} height="7" rx="1.8" width="3.8" x="21.5" y="13.2" />
          <rect fill={r.forest} height="7" rx="1.8" width="3.8" x="34.7" y="13.2" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="19" y="30" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="26" y="30" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="33" y="30" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="19" y="36" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="26" y="36" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="33" y="36" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="19" y="42" />
          <rect fill={r.forest} height="3.6" rx="1" width="4.4" x="26" y="42" />
          <circle cx="44.5" cy="43.5" fill={r.mint} r="8.6" stroke="#ffffff" strokeWidth="1.8" />
          <path d="M41 43.7 L43.5 46.2 L48.3 41" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" />
        </g>
      );

    case "access":
      return (
        <g filter={r.lightShadow}>
          <path d="M32 13 L16.5 19.2 V31 C16.5 41.2 23.2 48.4 32 51.8 C40.8 48.4 47.5 41.2 47.5 31 V19.2 Z" fill={r.forest} />
          <path d="M27.6 30.2 V26.8 A4.4 4.4 0 0 1 36.4 26.8 V30.2" fill="none" stroke={r.mint} strokeLinecap="round" strokeWidth="2.6" />
          <rect fill={r.mint} height="11.5" rx="2.8" width="14" x="25" y="29.6" />
          <circle cx="32" cy="34.4" fill={r.forest} r="1.7" />
          <path d="M32 35.5 V38.2" stroke={r.forest} strokeLinecap="round" strokeWidth="1.8" />
        </g>
      );

    case "audit":
      return (
        <g filter={r.lightShadow}>
          <path
            d="M19 25 A15.5 15.5 0 1 1 18.8 39"
            fill="none"
            stroke={r.forest}
            strokeLinecap="round"
            strokeWidth="3.8"
          />
          <path d="M14.5 28.5 L18.5 22 L24.5 26.5 Z" fill={r.forest} />
          <path d="M32.5 32.5 L40 37.5" stroke={r.forest} strokeLinecap="round" strokeWidth="3.2" />
          <path d="M32.5 22 V32.5" stroke={r.mint} strokeLinecap="round" strokeWidth="3.2" />
          <circle cx="32.5" cy="32.5" fill={r.mint} r="2.8" />
        </g>
      );

    case "module-bdtt":
      return (
        <g filter={r.lightShadow}>
          <g transform="translate(27 28.5)">
            {GEAR_ANGLES.map((angle) => (
              <rect
                fill={r.forest}
                height="5.2"
                key={angle}
                rx="1.4"
                transform={`rotate(${angle})`}
                width="4.4"
                x="-2.2"
                y="-15.8"
              />
            ))}
            <circle cx="0" cy="0" fill={r.forest} r="12" />
            <circle cx="0" cy="0" fill="#f3f7f5" r="5" />
          </g>
          <rect fill={r.forest} height="19.5" rx="4.5" stroke="#ffffff" strokeWidth="1.8" width="16.5" x="34.5" y="30" />
          <rect fill={r.forest} height="3.2" rx="1.4" width="7.2" x="39.2" y="28.2" />
          <path d="M38.8 40 L41.5 42.8 L47 36.8" stroke={r.mint} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
        </g>
      );

    case "module-am":
      return (
        <g filter={r.lightShadow}>
          <path d="M16.5 41.2 A16.5 16.5 0 0 1 15.2 31.5" stroke={r.forest} strokeLinecap="butt" strokeWidth="5.4" />
          <path d="M16 28.5 A16.5 16.5 0 0 1 22.8 19.2" stroke={r.forest} strokeLinecap="butt" strokeWidth="5.4" />
          <path d="M25.4 17.6 A16.5 16.5 0 0 1 36.6 17" stroke={r.forest} strokeLinecap="butt" strokeWidth="5.4" />
          <path d="M39.4 18.2 A16.5 16.5 0 0 1 47.4 27.6" stroke={r.mint} strokeLinecap="butt" strokeWidth="5.4" />
          <path d="M48.4 30.6 A16.5 16.5 0 0 1 46.8 41.2" stroke={r.mint} strokeLinecap="butt" strokeWidth="5.4" />
          <path d="M30.2 35 L43.4 22.4 L33.6 37 Z" fill={r.forest} />
          <circle cx="32" cy="36" fill={r.forest} r="4.2" />
        </g>
      );

    case "wo":
      return (
        <g filter={r.lightShadow}>
          <rect fill="#dce7e2" height="6.4" rx="3.2" width="34" x="15" y="21.5" />
          <rect fill={r.forest} height="10.5" rx="4.5" width="12" x="19" y="19.5" />
          <rect fill="#dce7e2" height="6.4" rx="3.2" width="34" x="15" y="36.5" />
          <rect fill={r.mint} height="10.5" rx="4.5" width="12" x="34" y="34.5" />
        </g>
      );

    case "khmt":
      return (
        <g filter={r.lightShadow}>
          <circle cx="32" cy="32" fill="none" r="17" stroke={r.forest} strokeWidth="3.6" />
          <circle cx="32" cy="32" fill="none" r="10.2" stroke={r.forest} strokeWidth="3" />
          <circle cx="32" cy="32" fill={r.mint} r="4.6" />
        </g>
      );

    default:
      return (
        <g filter={r.lightShadow}>
          <rect fill={r.forest} height="13" rx="4" width="13" x="17" y="17" />
          <rect fill={r.forest} height="13" rx="4" width="13" x="34" y="17" />
          <rect fill={r.forest} height="13" rx="4" width="13" x="17" y="34" />
          <rect fill={r.mint} height="13" rx="4" width="13" x="34" y="34" />
        </g>
      );
  }
};

const renderDarkGlyph = (moduleKey: string, r: ThemeRefs): React.ReactElement => {
  switch (moduleKey) {
    case "weekly":
      return (
        <g filter={r.darkShadow}>
          <rect fill={r.glassSoft} height="13" rx="3" stroke="#e2f8ee" strokeOpacity="0.58" strokeWidth="1" width="8.5" x="15" y="34" />
          <rect fill={r.glassFill} height="19" rx="3" stroke="#e2f8ee" strokeOpacity="0.68" strokeWidth="1" width="8.5" x="27.5" y="28" />
          <rect fill={r.glassFill} height="25.5" rx="3" stroke="#e2f8ee" strokeOpacity="0.78" strokeWidth="1" width="8.5" x="40" y="21.5" />
          <path
            d="M16.5 27.5 L27 20.5 L34 22.8 L46 14.8"
            fill="none"
            stroke="#d4f4e7"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.4"
          />
          <circle cx="46.5" cy="14.5" fill={r.mintGlow} r="7.5" />
          <circle cx="46.5" cy="14.5" fill="#7cf4c1" r="3.2" />
        </g>
      );

    case "people":
      return (
        <g filter={r.darkShadow}>
          <circle cx="40.5" cy="24" fill={r.glassSoft} r="5.6" stroke="#d4f4e7" strokeOpacity="0.4" strokeWidth="1" />
          <path
            d="M31.5 43.5 C31.5 36.2 35.6 33 40.5 33 C45.4 33 49.5 36.2 49.5 43.5 Z"
            fill={r.glassSoft}
            stroke="#d4f4e7"
            strokeOpacity="0.38"
            strokeWidth="1"
          />
          <circle cx="25.5" cy="23.5" fill={r.glassFill} r="6.8" stroke="#72f2be" strokeOpacity="0.95" strokeWidth="1.5" />
          <path
            d="M14 45.5 C14 36.2 19 32.5 25.5 32.5 C32 32.5 37 36.2 37 45.5 Z"
            fill={r.glassFill}
            stroke="#72f2be"
            strokeOpacity="0.95"
            strokeWidth="1.5"
          />
        </g>
      );

    case "leave":
      return (
        <g filter={r.darkShadow}>
          <rect fill={r.glassSoft} height="30" rx="6.5" stroke="#e2f8ee" strokeOpacity="0.65" strokeWidth="1.1" width="32" x="14" y="17.5" />
          <path d="M14 23.5 C14 20.2 16.7 17.5 20 17.5 H40 C43.3 17.5 46 20.2 46 23.5 V26 H14 Z" fill="#ffffff" fillOpacity="0.18" />
          <rect fill="#e2f8ee" fillOpacity="0.82" height="6.8" rx="1.8" width="3.6" x="21.5" y="13.2" />
          <rect fill="#e2f8ee" fillOpacity="0.82" height="6.8" rx="1.8" width="3.6" x="34.9" y="13.2" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="19" y="30" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="26" y="30" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="33" y="30" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="19" y="36" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="26" y="36" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="33" y="36" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="19" y="42" />
          <rect fill="#e2f8ee" fillOpacity="0.48" height="3.2" rx="1.2" width="4.4" x="26" y="42" />
          <circle cx="44.5" cy="43.5" fill="#17382c" r="9" stroke="#e2f8ee" strokeOpacity="0.78" strokeWidth="1.2" />
          <path d="M40.8 43.7 L43.4 46.3 L48.5 41" stroke="#6ee7b7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" />
        </g>
      );

    case "access":
      return (
        <g filter={r.darkShadow}>
          <path
            d="M32 13 L16.5 19.2 V31 C16.5 41.2 23.2 48.4 32 51.8 C40.8 48.4 47.5 41.2 47.5 31 V19.2 Z"
            fill={r.glassSoft}
            stroke="#e2f8ee"
            strokeOpacity="0.68"
            strokeWidth="1.3"
          />
          <circle cx="32" cy="34" fill={r.mintGlow} r="13" />
          <path d="M28 30 V26.8 A4 4 0 0 1 36 26.8 V30" fill="none" stroke="#9cf7d1" strokeLinecap="round" strokeWidth="2.3" />
          <rect fill="#6ee7b7" fillOpacity="0.88" height="10.5" rx="2.6" stroke="#d1fae5" strokeWidth="0.9" width="13" x="25.5" y="29.6" />
          <circle cx="32" cy="34.2" fill="#0f291f" r="1.5" />
          <path d="M32 35.2 V37.6" stroke="#0f291f" strokeLinecap="round" strokeWidth="1.6" />
        </g>
      );

    case "audit":
      return (
        <g filter={r.darkShadow}>
          <path
            d="M19 25 A15.5 15.5 0 1 1 18.8 39"
            fill="none"
            stroke="#d6f5e8"
            strokeLinecap="round"
            strokeOpacity="0.72"
            strokeWidth="3.4"
          />
          <path d="M14.5 28.5 L18.5 22 L24.5 26.5 Z" fill="#d6f5e8" fillOpacity="0.85" />
          <circle cx="32.5" cy="32.5" fill={r.mintGlow} r="10" />
          <path d="M32.5 22 V32.5 L39.5 37.2" stroke="#72f2be" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8" />
          <circle cx="32.5" cy="32.5" fill="#d1fae5" r="2.2" />
        </g>
      );

    case "module-bdtt":
      return (
        <g filter={r.darkShadow}>
          <g transform="translate(27 28.5)">
            {GEAR_ANGLES.map((angle) => (
              <rect
                fill="#c8efe0"
                fillOpacity="0.58"
                height="5"
                key={angle}
                rx="1.3"
                transform={`rotate(${angle})`}
                width="4.2"
                x="-2.1"
                y="-15.4"
              />
            ))}
            <circle cx="0" cy="0" fill={r.glassFill} r="11.6" stroke="#e2f8ee" strokeOpacity="0.65" strokeWidth="1.1" />
            <circle cx="0" cy="0" fill="#132e23" r="4.8" stroke="#e2f8ee" strokeOpacity="0.45" strokeWidth="0.9" />
          </g>
          <rect fill="#183a2d" height="18" rx="4.5" stroke="#e2f8ee" strokeOpacity="0.72" strokeWidth="1.1" width="18" x="33.5" y="31.5" />
          <path d="M38.2 40.5 L41.2 43.5 L47.2 37.2" stroke="#6ee7b7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" />
        </g>
      );

    case "module-am":
      return (
        <g filter={r.darkShadow}>
          <circle cx="32" cy="32" fill={r.glassSoft} r="17.5" stroke="#d8f5e9" strokeOpacity="0.68" strokeWidth="2.4" />
          <path d="M44.5 22 A15.5 15.5 0 0 1 42.2 43.8" fill="none" stroke="#6ee7b7" strokeLinecap="round" strokeWidth="3.2" />
          <path d="M31.2 33.8 L41.8 22.8 L34.2 35.5 Z" fill="#a7f3d0" />
          <circle cx="32" cy="34" fill={r.glassFill} r="3.6" stroke="#e2f8ee" strokeOpacity="0.82" strokeWidth="1" />
        </g>
      );

    case "wo":
      return (
        <g filter={r.darkShadow}>
          <rect fill={r.glassSoft} height="6" rx="3" width="34" x="15" y="22" />
          <rect fill={r.glassFill} height="10.2" rx="4.5" stroke="#e2f8ee" strokeOpacity="0.75" strokeWidth="1" width="11.5" x="19" y="19.8" />
          <rect fill={r.glassSoft} height="6" rx="3" width="34" x="15" y="36.5" />
          <rect fill="#6ee7b7" fillOpacity="0.85" height="10.2" rx="4.5" stroke="#d1fae5" strokeWidth="1" width="11.5" x="34" y="34.4" />
        </g>
      );

    case "khmt":
      return (
        <g filter={r.darkShadow}>
          <circle cx="32" cy="32" fill={r.glassSoft} r="17" stroke="#e2f8ee" strokeOpacity="0.62" strokeWidth="1.4" />
          <circle cx="32" cy="32" fill="none" r="10.4" stroke="#e2f8ee" strokeOpacity="0.78" strokeWidth="1.6" />
          <circle cx="32" cy="32" fill={r.mintGlow} r="7" />
          <circle cx="32" cy="32" fill="#6ee7b7" r="3.8" />
        </g>
      );

    default:
      return (
        <g filter={r.darkShadow}>
          <rect fill={r.glassFill} height="13" rx="4" stroke="#e2f8ee" strokeOpacity="0.65" strokeWidth="1" width="13" x="17" y="17" />
          <rect fill={r.glassSoft} height="13" rx="4" stroke="#e2f8ee" strokeOpacity="0.5" strokeWidth="1" width="13" x="34" y="17" />
          <rect fill={r.glassSoft} height="13" rx="4" stroke="#e2f8ee" strokeOpacity="0.5" strokeWidth="1" width="13" x="17" y="34" />
          <rect fill="#6ee7b7" fillOpacity="0.85" height="13" rx="4" width="13" x="34" y="34" />
        </g>
      );
  }
};

export const XuongModuleIcon = ({
  moduleKey,
  size = "lg",
  disabled = false,
  className
}: XuongModuleIconProps): React.ReactElement => {
  const uid = useId().replace(/:/g, "");
  const refs: ThemeRefs = {
    forest: `url(#${uid}-forest)`,
    mint: `url(#${uid}-mint)`,
    glassFill: `url(#${uid}-glass-fill)`,
    glassSoft: `url(#${uid}-glass-soft)`,
    mintGlow: `url(#${uid}-mint-glow)`,
    darkShadow: `url(#${uid}-dark-shadow)`,
    lightShadow: `url(#${uid}-light-shadow)`
  };

  return (
    <span
      aria-hidden="true"
      className={cn(
        "v10-module-icon",
        SIZE_CLASSES[size],
        disabled && "v10-module-icon-disabled",
        className
      )}
      data-module-key={moduleKey}
    >
      <svg className="h-full w-full" fill="none" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient gradientUnits="userSpaceOnUse" id={`${uid}-forest`} x1="16" x2="48" y1="12" y2="52">
            <stop offset="0%" stopColor="#265d47" />
            <stop offset="100%" stopColor="#123628" />
          </linearGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={`${uid}-mint`} x1="20" x2="48" y1="14" y2="50">
            <stop offset="0%" stopColor="#46e09e" />
            <stop offset="100%" stopColor="#1ea970" />
          </linearGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={`${uid}-glass-fill`} x1="16" x2="48" y1="14" y2="50">
            <stop offset="0%" stopColor="#e8fbf3" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#b7e9d5" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={`${uid}-glass-soft`} x1="16" x2="48" y1="14" y2="50">
            <stop offset="0%" stopColor="#d5f5e7" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#8ed4b7" stopOpacity="0.09" />
          </linearGradient>
          <radialGradient cx="50%" cy="50%" id={`${uid}-mint-glow`} r="50%">
            <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0" />
          </radialGradient>
          <filter height="130%" id={`${uid}-light-shadow`} width="130%" x="-15%" y="-10%">
            <feDropShadow dx="0" dy="1.4" floodColor="#0f2d21" floodOpacity="0.18" stdDeviation="1.1" />
          </filter>
          <filter height="130%" id={`${uid}-dark-shadow`} width="130%" x="-15%" y="-10%">
            <feDropShadow dx="0" dy="1.5" floodColor="#04100b" floodOpacity="0.45" stdDeviation="1.2" />
          </filter>
        </defs>

        <g className="v10-mi-light">
          <rect height="54" rx="14" stroke="#ffffff" strokeOpacity="0.95" strokeWidth="1.2" width="54" x="5" y="5" />
          {renderLightGlyph(moduleKey, refs)}
        </g>

        <g className="v10-mi-dark">
          <rect height="58" rx="16" stroke="#b6ecd4" strokeOpacity="0.24" strokeWidth="1.2" width="58" x="3" y="3" />
          {renderDarkGlyph(moduleKey, refs)}
        </g>
      </svg>
    </span>
  );
};
