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

interface ModulePalette {
  readonly bgStart: string;
  readonly bgMid: string;
  readonly bgEnd: string;
  readonly bloom: string;
}

const SIZE_CLASSES: Readonly<Record<XuongModuleIconSize, string>> = {
  sm: "h-10 w-10 rounded-[12px]",
  md: "h-14 w-14 rounded-[16px]",
  lg: "h-[62px] w-[62px] rounded-[19px]"
};

const MODULE_PALETTES: Readonly<Record<string, ModulePalette>> = {
  weekly: {
    bgStart: "#0d3527",
    bgMid: "#137a55",
    bgEnd: "#1cb07b",
    bloom: "#6ee7b7"
  },
  "module-bdtt": {
    bgStart: "#0c2e33",
    bgMid: "#0e6c6b",
    bgEnd: "#159a90",
    bloom: "#5eead4"
  },
  "module-am": {
    bgStart: "#0c2b3b",
    bgMid: "#0d6887",
    bgEnd: "#1696b8",
    bloom: "#67e8f9"
  },
  people: {
    bgStart: "#3d230d",
    bgMid: "#9e5617",
    bgEnd: "#d48228",
    bloom: "#fde68a"
  },
  leave: {
    bgStart: "#0e2b45",
    bgMid: "#1768a3",
    bgEnd: "#2693d6",
    bloom: "#bae6fd"
  },
  access: {
    bgStart: "#211945",
    bgMid: "#4e41a3",
    bgEnd: "#7566d6",
    bloom: "#ddd6fe"
  },
  audit: {
    bgStart: "#14221f",
    bgMid: "#314b44",
    bgEnd: "#4c6e64",
    bloom: "#a7f3d0"
  },
  wo: {
    bgStart: "#0f342b",
    bgMid: "#125c47",
    bgEnd: "#147e5f",
    bloom: "#6ee7b7"
  },
  khmt: {
    bgStart: "#133428",
    bgMid: "#186242",
    bgEnd: "#1d8654",
    bloom: "#86efac"
  }
};

const DEFAULT_PALETTE: ModulePalette = {
  bgStart: "#0f3829",
  bgMid: "#125f43",
  bgEnd: "#14845c",
  bloom: "#6ee7b7"
};

const GEAR_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

const renderModuleGlyph = (moduleKey: string, uid: string): React.ReactElement => {
  const glassBright = `url(#${uid}-glass-bright)`;
  const glassSoft = `url(#${uid}-glass-soft)`;

  switch (moduleKey) {
    case "weekly":
      return (
        <g>
          <rect
            fill="#ffffff"
            fillOpacity="0.16"
            height="32"
            rx="7"
            stroke="#ffffff"
            strokeOpacity="0.28"
            strokeWidth="0.9"
            transform="rotate(-5 32 34)"
            width="34"
            x="15"
            y="18"
          />
          <rect fill={glassSoft} height="13" rx="3.5" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.9" width="7" x="17" y="34" />
          <rect fill={glassBright} height="19" rx="3.5" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="0.9" width="7" x="28" y="28" />
          <rect fill={glassBright} height="26" rx="3.5" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="0.9" width="7" x="39" y="21" />
          <path d="M16 28.5 C23 26.5, 30 21.5, 44.5 14.5" stroke="#a7f3d0" strokeLinecap="round" strokeWidth="2.4" />
          <circle cx="44.5" cy="14.5" fill="#6ee7b7" fillOpacity="0.38" r="4.8" />
          <circle cx="44.5" cy="14.5" fill="#ffffff" r="2.2" />
        </g>
      );

    case "module-bdtt":
      return (
        <g>
          <g transform="translate(26 27)">
            {GEAR_ANGLES.map((angle) => (
              <rect
                fill="#99f6e4"
                fillOpacity="0.44"
                height="4.4"
                key={angle}
                rx="1.4"
                transform={`rotate(${angle})`}
                width="3.6"
                x="-1.8"
                y="-14.2"
              />
            ))}
            <circle cx="0" cy="0" fill="#99f6e4" fillOpacity="0.36" r="10.6" stroke="#ccfbf1" strokeOpacity="0.55" strokeWidth="1" />
            <circle cx="0" cy="0" fill="#0d4a4b" fillOpacity="0.65" r="4.6" />
          </g>
          <rect fill={glassBright} height="23" rx="7" stroke="#ffffff" strokeOpacity="0.78" strokeWidth="1.1" width="23" x="27" y="27" />
          <path d="M33 38.8 L37.2 42.8 L44.6 34.2" stroke="#0d5c57" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.7" />
          <circle cx="45" cy="32" fill="#2dd4bf" r="1.8" />
        </g>
      );

    case "module-am":
      return (
        <g>
          <circle cx="32" cy="33" fill="#ffffff" fillOpacity="0.16" r="19" stroke="#ffffff" strokeOpacity="0.42" strokeWidth="1" />
          <path d="M18.6 41.6 A15.8 15.8 0 1 1 45.4 41.6" stroke="#ffffff" strokeLinecap="round" strokeOpacity="0.28" strokeWidth="3.8" />
          <path d="M18.6 41.6 A15.8 15.8 0 0 1 43.2 21.8" stroke="#a5f3fc" strokeLinecap="round" strokeWidth="4.2" />
          <line stroke="#ffffff" strokeLinecap="round" strokeOpacity="0.72" strokeWidth="1.6" x1="18.2" x2="21.4" y1="33" y2="33" />
          <line stroke="#ffffff" strokeLinecap="round" strokeOpacity="0.85" strokeWidth="1.6" x1="32" x2="32" y1="19.2" y2="22.4" />
          <line stroke="#ffffff" strokeLinecap="round" strokeOpacity="0.72" strokeWidth="1.6" x1="42.6" x2="45.8" y1="33" y2="33" />
          <path d="M30.2 34.6 L43.4 21.6 L33.8 36 Z" fill="#ffffff" />
          <circle cx="32" cy="33" fill={glassBright} r="4.6" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1" />
          <circle cx="32" cy="33" fill="#0c2b3b" r="1.9" />
        </g>
      );

    case "people":
      return (
        <g>
          <circle cx="40.5" cy="24.5" fill={glassSoft} r="5.6" stroke="#ffffff" strokeOpacity="0.42" strokeWidth="0.9" />
          <path
            d="M31.2 46 C31.2 37.8 35.6 34.5 40.5 34.5 C45.4 34.5 49.6 37.8 49.6 46 Z"
            fill={glassSoft}
            stroke="#ffffff"
            strokeOpacity="0.38"
            strokeWidth="0.9"
          />
          <circle cx="25.5" cy="23" fill={glassBright} r="6.8" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1" />
          <path
            d="M14.2 47 C14.2 36.8 19.2 32.8 25.5 32.8 C31.8 32.8 36.8 36.8 36.8 47 Z"
            fill={glassBright}
            stroke="#ffffff"
            strokeOpacity="0.78"
            strokeWidth="1"
          />
          <circle cx="46" cy="17.5" fill="#fde68a" fillOpacity="0.35" r="4.2" />
          <circle cx="46" cy="17.5" fill="#fef3c7" r="2" />
        </g>
      );

    case "leave": {
      const calClip = `${uid}-cal-clip`;
      const cells = [
        [20, 31],
        [27.5, 31],
        [35, 31],
        [20, 38],
        [27.5, 38],
        [35, 38]
      ] as const;
      return (
        <g>
          <defs>
            <clipPath id={calClip}>
              <rect height="31" rx="8" width="32" x="14" y="17" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${calClip})`}>
            <rect fill={glassBright} height="31" width="32" x="14" y="17" />
            <rect fill="#ffffff" fillOpacity="0.34" height="9.5" width="32" x="14" y="17" />
          </g>
          <rect fill="none" height="31" rx="8" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="1" width="32" x="14" y="17" />
          <rect fill="#ffffff" height="6.8" rx="1.8" width="3.6" x="21.5" y="13.2" />
          <rect fill="#ffffff" height="6.8" rx="1.8" width="3.6" x="34.9" y="13.2" />
          {cells.map(([cx, cy]) => (
            <rect fill="#0e3454" fillOpacity="0.22" height="4.2" key={`${cx}-${cy}`} rx="1.4" width="5.2" x={cx} y={cy} />
          ))}
          <circle cx="45" cy="44" fill="#0e3454" r="9.5" stroke="#ffffff" strokeOpacity="0.88" strokeWidth="1.5" />
          <path d="M41.2 44.2 L43.8 46.8 L49 41.4" stroke="#6ee7b7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" />
        </g>
      );
    }

    case "access":
      return (
        <g>
          <circle cx="32" cy="32" r="20" stroke="#ddd6fe" strokeOpacity="0.26" strokeWidth="1.4" />
          <path
            d="M32 13.5 L16.5 19.8 V31.5 C16.5 41.4 23.2 48.2 32 51.6 V13.5 Z"
            fill={glassBright}
          />
          <path
            d="M32 13.5 L47.5 19.8 V31.5 C47.5 41.4 40.8 48.2 32 51.6 V13.5 Z"
            fill={glassSoft}
          />
          <path
            d="M32 13.5 L47.5 19.8 V31.5 C47.5 41.4 40.8 48.2 32 51.6 C23.2 48.2 16.5 41.4 16.5 31.5 V19.8 Z"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.78"
            strokeWidth="1.1"
          />
          <rect fill="#312670" fillOpacity="0.88" height="9.2" rx="2.6" width="12" x="26" y="30" />
          <path d="M28.5 30 V27.4 A3.5 3.5 0 0 1 35.5 27.4 V30" stroke="#312670" strokeLinecap="round" strokeOpacity="0.88" strokeWidth="2.4" />
          <circle cx="32" cy="34.5" fill="#ede9fe" r="1.6" />
        </g>
      );

    case "audit":
      return (
        <g>
          <rect
            fill="#ffffff"
            fillOpacity="0.16"
            height="31"
            rx="6.5"
            stroke="#ffffff"
            strokeOpacity="0.28"
            strokeWidth="0.9"
            transform="rotate(-6 30 32)"
            width="25"
            x="17"
            y="16"
          />
          <path d="M21 23 A15 15 0 1 1 19 38" stroke={glassBright} strokeLinecap="round" strokeWidth="3.4" />
          <path d="M18.2 19 L20.4 24.4 L26 22.8" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" />
          <path d="M33 25 V33.2 L39 36.6" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
          <circle cx="45.5" cy="44.5" fill="#6ee7b7" fillOpacity="0.34" r="4.6" />
          <circle cx="45.5" cy="44.5" fill="#6ee7b7" r="2.2" />
        </g>
      );

    case "wo":
      return (
        <g>
          <rect fill="#ffffff" fillOpacity="0.22" height="5.5" rx="2.75" width="34" x="15" y="22.5" />
          <rect fill={glassBright} height="10" rx="4.5" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1" width="11" x="20" y="20.2" />
          <rect fill="#ffffff" fillOpacity="0.22" height="5.5" rx="2.75" width="34" x="15" y="36.5" />
          <rect fill={glassBright} height="10" rx="4.5" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1" width="11" x="34" y="34.2" />
          <circle cx="45" cy="25.2" fill="#6ee7b7" r="2" />
        </g>
      );

    case "khmt":
      return (
        <g>
          <circle cx="32" cy="32" fill="#ffffff" fillOpacity="0.14" r="17.5" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.2" />
          <circle cx="32" cy="32" fill={glassSoft} r="11" stroke="#ffffff" strokeOpacity="0.72" strokeWidth="1.2" />
          <circle cx="32" cy="32" fill="#a7f3d0" r="4.5" />
          <circle cx="32" cy="32" fill="#ffffff" r="2" />
        </g>
      );

    default:
      return (
        <g>
          <rect fill={glassBright} height="13" rx="4" width="13" x="17" y="17" />
          <rect fill={glassSoft} height="13" rx="4" width="13" x="34" y="17" />
          <rect fill={glassSoft} height="13" rx="4" width="13" x="17" y="34" />
          <rect fill={glassBright} height="13" rx="4" width="13" x="34" y="34" />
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
  const palette = MODULE_PALETTES[moduleKey] ?? DEFAULT_PALETTE;
  const bgId = `${uid}-bg`;
  const bloomId = `${uid}-bloom`;
  const rimId = `${uid}-rim`;
  const glassBrightId = `${uid}-glass-bright`;
  const glassSoftId = `${uid}-glass-soft`;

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
          <linearGradient gradientUnits="userSpaceOnUse" id={bgId} x1="6" x2="58" y1="4" y2="60">
            <stop offset="0%" stopColor={palette.bgStart} />
            <stop offset="52%" stopColor={palette.bgMid} />
            <stop offset="100%" stopColor={palette.bgEnd} />
          </linearGradient>
          <radialGradient cx="0" cy="0" gradientTransform="translate(18 14) rotate(48) scale(36)" gradientUnits="userSpaceOnUse" id={bloomId} r="1">
            <stop offset="0%" stopColor={palette.bloom} stopOpacity="0.46" />
            <stop offset="100%" stopColor={palette.bloom} stopOpacity="0" />
          </radialGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={rimId} x1="8" x2="56" y1="4" y2="60">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.56" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={glassBrightId} x1="16" x2="48" y1="14" y2="52">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.68" />
          </linearGradient>
          <linearGradient gradientUnits="userSpaceOnUse" id={glassSoftId} x1="16" x2="48" y1="14" y2="52">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.34" />
          </linearGradient>
        </defs>

        <rect fill={`url(#${bgId})`} height="64" width="64" />
        <circle cx="18" cy="14" fill={`url(#${bloomId})`} r="34" />
        <ellipse cx="32" cy="8" fill="#ffffff" fillOpacity="0.14" rx="28" ry="12" />
        <rect height="62" rx="18" stroke={`url(#${rimId})`} strokeWidth="1.2" width="62" x="1" y="1" />

        {renderModuleGlyph(moduleKey, uid)}
      </svg>
    </span>
  );
};
