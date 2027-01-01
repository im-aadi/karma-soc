import type { SVGProps } from "react";
type Props = SVGProps<SVGSVGElement> & { size?: number };
function glyph(line: string, facet?: string) {
  return function Glyph({ size = 22, ...props }: Props) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
        aria-hidden="true"
        className="karma-icon"
        {...props}
      >
        {facet && <path d={facet} fill="currentColor" stroke="none" />}
        <path d={line} />
      </svg>
    );
  };
}
const shield = "M3 4 12 6 21 4 20 15 12 22 4 15Z ";
export const LayoutGrid = glyph(
  "M3 11V4L10 2V9ZM14 15L21 13V20L14 22ZM3 15L10 13V20L3 22Z",
  "M13 2H22V8L13 11Z",
);
export const ShieldAlert = glyph(
  shield + "M12 10V13",
  "M10.4 16 12 14.4 13.6 16 12 17.6Z",
);
export const ShieldCheck = glyph(shield + "M8 12L11 15 16 10");
export const ShieldBan = glyph(shield + "M9 10L15 16M15 10L9 16");
export const Layers = glyph(
  "M3 12 12 17 21 12M3 17 12 22 21 17",
  "M1 7 12 1 23 7 12 13Z",
);
export const History = glyph(
  "M3 9 7 4 15 3 21 9V16L16 21H8L4 17M3 4V10H9M12 8V13L16 15",
);
export const Database = glyph(
  "M3 5 12 2 21 5V18L12 22 3 18ZM3 5 12 9 21 5M3 12 12 16 21 12",
);
export const Clock3 = glyph("M8 2H16L22 8V16L16 22H8L2 16V8ZM12 6V12L16 14");
export const Activity = glyph("M2 13H6L10 4 14 20 18 11H22");
export const TriangleAlert = glyph(
  "M10 4H14L22 18 21 20H3L2 18ZM12 9V12",
  "M10.4 16 12 14.4 13.6 16 12 17.6Z",
);
export const CheckCircle2 = glyph(
  "M20 12V16L15 21H8L3 16V8L8 3H15M8 11 12 15 22 5",
);
export const Download = glyph("M3 16V20H18L21 17V15M12 3V15M7 10L12 15 17 10");
export const Search = glyph("M7 3H14L18 7V14L14 18H7L3 14V7ZM16 16L22 22");
export const ChevronRight = glyph("M8 4 16 12 8 20");
export const X = glyph("M5 5 19 19M19 5 5 19");
export const Pause = glyph("M6 5H9V19H6ZM15 5H18V19H15Z");
export const Play = glyph("M6 3 21 12 6 21Z");
export const Radio = glyph(
  "M6 6 2 10V14L6 18M18 6 22 10V14L18 18",
  "M7 12 12 7 17 12 12 17Z",
);
export const AppWindow = glyph("M2 5H18L22 9V20H2ZM2 10H22M6 13V16H10");
export const Ban = glyph("M8 2H16L22 8V16L16 22H8L2 16V8ZM5 5 19 19");
export const RefreshCw = glyph(
  "M3 10 8 4H16L21 10M21 4V10H15M21 14 16 20H8L3 14M3 20V14H9",
);
export const FolderOpen = glyph("M2 19V4H9L12 7H20M2 19L6 10H22L18 19Z");
export const Bell = glyph(
  "M3 17 5 13V7L10 3H14L19 7V13L21 17ZM10 20 12 22 14 20",
);
export const ArrowDown = glyph("M12 3V21M5 14L12 21 19 14");
export const ArrowUp = glyph("M12 21V3M5 10L12 3 19 10");
export const BrainCircuit = glyph(
  "M10 3H7L3 7V16L8 21H10V17M14 3H17L21 7V16L16 21H14V17M3 12H6M18 12H21M12 3V6",
  "M8 12 12 8 16 12 12 16Z",
);
export const Settings = glyph(
  "M3 6H6M12 6H21M3 18H12M18 18H21M6 6L9 3 12 6 9 9ZM12 18L15 15 18 18 15 21Z",
);
