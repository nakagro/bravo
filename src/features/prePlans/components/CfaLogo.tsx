import { TACTICAL_MARKER_META } from "../constants";
import type { MapMarkerCategory } from "../types";

const CHECKER_CELLS = [0, 1, 2].flatMap((row) =>
  [0, 1, 2, 3, 4]
    .filter((col) => (row + col) % 2 === 0)
    .map((col) => ({ row, col })),
);

export function CfaLogo({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-label="CFA emblem"
      role="img"
    >
      <rect x="2" y="2" width="96" height="96" fill="#FFFFFF" stroke="#000000" strokeWidth="3.8" />
      {/* Authentic 5x3 CFA checkerboard */}
      {CHECKER_CELLS.map(({ row, col }) => (
        <rect
          key={`${row}-${col}`}
          x={15 + col * 14}
          y={11.4 + row * 14}
          width="14"
          height="14"
          fill="#000000"
        />
      ))}
      <text
        x="50"
        y="88"
        textAnchor="middle"
        fill="#000000"
        fontFamily="'Arial Black', Arial, Helvetica, sans-serif"
        fontWeight="900"
        fontStyle="italic"
        fontSize="34"
        letterSpacing="-1"
      >
        CFA
      </text>
    </svg>
  );
}

export function TacticalMarkerSymbol({
  category,
  size = 22,
  labelOverride,
}: {
  category: MapMarkerCategory;
  size?: number;
  labelOverride?: string;
}) {
  const meta = TACTICAL_MARKER_META[category];
  const text = labelOverride ?? meta.shortCode;
  const fontSize = text.length >= 3 ? 8.5 : text.length === 2 ? 10 : 12;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      className="shrink-0 select-none"
      aria-hidden="true"
    >
      {meta.shape === "circle" && (
        <circle
          cx="14"
          cy="14"
          r="12"
          fill={meta.fillColor}
          stroke={meta.strokeColor}
          strokeWidth="2"
        />
      )}
      {meta.shape === "ring" && (
        <circle
          cx="14"
          cy="14"
          r="11.5"
          fill={meta.fillColor}
          stroke={meta.strokeColor}
          strokeWidth="3.5"
        />
      )}
      {meta.shape === "square" && (
        <rect
          x="2.5"
          y="2.5"
          width="23"
          height="23"
          rx="3"
          fill={meta.fillColor}
          stroke={meta.strokeColor}
          strokeWidth="2"
        />
      )}
      {meta.shape === "diamond" && (
        <polygon
          points="14,1.5 26.5,14 14,26.5 1.5,14"
          fill={meta.fillColor}
          stroke={meta.strokeColor}
          strokeWidth="2"
        />
      )}
      {meta.shape === "shield" && (
        <path
          d="M3 4 H25 V15 C25 21 19 25 14 26.5 C9 25 3 21 3 15 Z"
          fill={meta.fillColor}
          stroke={meta.strokeColor}
          strokeWidth="2"
        />
      )}
      {meta.shape === "pill" && (
        <rect
          x="1.5"
          y="4.5"
          width="25"
          height="19"
          rx="9.5"
          fill={meta.fillColor}
          stroke={meta.strokeColor}
          strokeWidth="2"
        />
      )}
      <text
        x="14"
        y="17.5"
        textAnchor="middle"
        fill={meta.textColor}
        fontFamily="Arial, Helvetica, sans-serif"
        fontWeight="900"
        fontSize={fontSize}
      >
        {text}
      </text>
    </svg>
  );
}
