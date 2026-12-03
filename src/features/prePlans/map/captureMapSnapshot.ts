import type { Map as MapLibreMap } from "maplibre-gl";
import { TACTICAL_MARKER_META } from "../constants";
import type { MapAnnotation } from "../types";

export interface MapSnapshotResult {
  blob: Blob;
  dataUrl: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHaloText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  textColor = "#111827",
) {
  ctx.save();
  ctx.font = `bold ${fontSize}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, fontSize * 0.28);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = textColor;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawNorthArrow(ctx: CanvasRenderingContext2D, width: number, dpr: number, bearingDeg: number) {
  const radius = 22 * dpr;
  const cx = width - radius - 16 * dpr;
  const cy = radius + 16 * dpr;

  ctx.save();
  ctx.translate(cx, cy);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fill();
  ctx.lineWidth = 2 * dpr;
  ctx.strokeStyle = "#111827";
  ctx.stroke();

  ctx.rotate((-bearingDeg * Math.PI) / 180);

  // North red pointer
  ctx.beginPath();
  ctx.moveTo(0, -radius * 0.68);
  ctx.lineTo(radius * 0.34, radius * 0.25);
  ctx.lineTo(0, radius * 0.08);
  ctx.lineTo(-radius * 0.34, radius * 0.25);
  ctx.closePath();
  ctx.fillStyle = "#DC2626";
  ctx.fill();

  ctx.font = `900 ${Math.round(11 * dpr)}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#111827";
  ctx.fillText("N", 0, radius * 0.56);

  ctx.restore();
}

export async function captureMapSnapshot(
  map: MapLibreMap,
  annotations: MapAnnotation[],
  bearing: number,
): Promise<MapSnapshotResult> {
  // Ensure the latest WebGL frame is drawn before reading the canvas
  map.triggerRepaint();
  await new Promise((resolve) => requestAnimationFrame(resolve));

  const webglCanvas = map.getCanvas();
  const width = webglCanvas.width;
  const height = webglCanvas.height;
  if (width === 0 || height === 0) {
    throw new Error("Map canvas is not ready yet");
  }

  const clientW = Math.max(1, webglCanvas.clientWidth || width);
  const clientH = Math.max(1, webglCanvas.clientHeight || height);
  const scaleX = width / clientW;
  const scaleY = height / clientH;
  const dpr = (scaleX + scaleY) / 2;

  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to create 2D export canvas");
  }

  ctx.drawImage(webglCanvas, 0, 0, width, height);

  // Draw labels for lines and polygons
  for (const annotation of annotations) {
    if (annotation.kind === "line" && annotation.coordinates.length >= 2 && annotation.label.trim()) {
      const mid = annotation.coordinates[Math.floor(annotation.coordinates.length / 2)];
      const pt = map.project([mid.lng, mid.lat]);
      drawHaloText(ctx, annotation.label.trim(), pt.x * scaleX, pt.y * scaleY + 6 * dpr, Math.round(11 * dpr));
    } else if (
      annotation.kind === "polygon" &&
      annotation.coordinates.length >= 3 &&
      annotation.label.trim()
    ) {
      let sumLng = 0;
      let sumLat = 0;
      for (const c of annotation.coordinates) {
        sumLng += c.lng;
        sumLat += c.lat;
      }
      const pt = map.project([
        sumLng / annotation.coordinates.length,
        sumLat / annotation.coordinates.length,
      ]);
      drawHaloText(ctx, annotation.label.trim(), pt.x * scaleX, pt.y * scaleY - 6 * dpr, Math.round(11 * dpr));
    }
  }

  // Draw crisp tactical markers
  for (const annotation of annotations) {
    if (annotation.kind !== "marker") continue;
    const meta = TACTICAL_MARKER_META[annotation.category];
    const projected = map.project([annotation.lng, annotation.lat]);
    const x = projected.x * scaleX;
    const y = projected.y * scaleY;

    if (x < -40 || y < -40 || x > width + 40 || y > height + 40) continue;

    const r = 13 * dpr;
    ctx.save();
    ctx.fillStyle = meta.fillColor;
    ctx.strokeStyle = meta.strokeColor;
    ctx.lineWidth = (meta.shape === "ring" ? 3.2 : 2) * dpr;

    if (meta.shape === "circle" || meta.shape === "ring") {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (meta.shape === "square") {
      drawRoundedRect(ctx, x - r, y - r, r * 2, r * 2, 3 * dpr);
      ctx.fill();
      ctx.stroke();
    } else if (meta.shape === "diamond") {
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.15);
      ctx.lineTo(x + r * 1.15, y);
      ctx.lineTo(x, y + r * 1.15);
      ctx.lineTo(x - r * 1.15, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (meta.shape === "shield") {
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y - r);
      ctx.lineTo(x + r, y + r * 0.25);
      ctx.quadraticCurveTo(x + r * 0.6, y + r * 0.9, x, y + r * 1.1);
      ctx.quadraticCurveTo(x - r * 0.6, y + r * 0.9, x - r, y + r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      drawRoundedRect(ctx, x - r * 1.2, y - r * 0.85, r * 2.4, r * 1.7, r * 0.85);
      ctx.fill();
      ctx.stroke();
    }

    const codeFontSize = Math.round(
      (meta.shortCode.length >= 3 ? 8.5 : meta.shortCode.length === 2 ? 9.5 : 11.5) * dpr,
    );
    ctx.font = `900 ${codeFontSize}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = meta.textColor;
    ctx.fillText(meta.shortCode, x, y + 0.5 * dpr);
    ctx.restore();

    const label = annotation.label.trim();
    if (label && label !== meta.shortCode) {
      drawHaloText(ctx, label, x, y + r + 3 * dpr, Math.round(10.5 * dpr));
    }
  }

  drawNorthArrow(ctx, width, dpr, bearing);

  const dataUrl = out.toDataURL("image/png");
  const blob = await new Promise<Blob>((resolve, reject) => {
    out.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("Failed to encode PNG map snapshot"));
    }, "image/png");
  });

  return { blob, dataUrl };
}
