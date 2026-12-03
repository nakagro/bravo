import { useLayoutEffect, useRef, useState } from "react";
import type { PrePlanDetail } from "../types";
import { PrePlanPrintSheet } from "./PrePlanPrintSheet";

// 406mm x 283mm at CSS 96dpi (~3.779527559 px/mm)
const SHEET_PX_WIDTH = 406 * 3.779527559;
const SHEET_PX_HEIGHT = 283 * 3.779527559;

interface ScaledA3PreviewProps {
  plan: PrePlanDetail;
  includeMapPage?: boolean;
  includeSupplementaryPages?: boolean;
}

export function ScaledA3Preview({
  plan,
  includeMapPage = true,
  includeSupplementaryPages = true,
}: ScaledA3PreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.65);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setScale(Math.min(1, w / SHEET_PX_WIDTH));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const showMap = Boolean(includeMapPage && plan.map?.enabled && plan.map?.includeInPrint);
  const totalPages = 1 + (showMap ? 1 : 0) + (includeSupplementaryPages ? plan.pages.length : 0);
  const gapPx = 20;
  const totalUnscaledHeight = totalPages * SHEET_PX_HEIGHT + Math.max(0, totalPages - 1) * gapPx;

  return (
    <div ref={hostRef} className="w-full overflow-hidden">
      <div
        className="mx-auto"
        style={{
          width: SHEET_PX_WIDTH * scale,
          height: totalUnscaledHeight * scale,
        }}
      >
        <div
          className="origin-top-left [&_.preplan-print-root]:space-y-[20px] [&_.preplan-sheet]:shadow-md [&_.preplan-sheet]:border [&_.preplan-sheet]:border-neutral-300"
          style={{
            width: SHEET_PX_WIDTH,
            transform: `scale(${scale})`,
          }}
        >
          <PrePlanPrintSheet
            plan={plan}
            includeMapPage={includeMapPage}
            includeSupplementaryPages={includeSupplementaryPages}
          />
        </div>
      </div>
    </div>
  );
}
