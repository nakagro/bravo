import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  formatPrePlanDate,
  TACTICAL_LINE_META,
  TACTICAL_MARKER_META,
  TACTICAL_POLYGON_META,
} from "../constants";
import { collectUsedLegendItems } from "../map/mapStyles";
import type { PrePlanDetail } from "../types";
import { contactPeople, formatContactLines, occupantTypes } from "./occupancyContacts";

const PAGE_W = 420;
const PAGE_H = 297;
const MARGIN = 6;
const CONTENT_W = PAGE_W - MARGIN * 2; // 408mm

const GREY_HEADER: [number, number, number] = [217, 217, 217];
const BLUE_SIDEBAR: [number, number, number] = [141, 180, 226];
const YELLOW_FILL: [number, number, number] = [255, 255, 153];
const RED_KEY: [number, number, number] = [238, 0, 0];
const RED_TEXT: [number, number, number] = [204, 0, 0];
const BLACK: [number, number, number] = [0, 0, 0];
const WHITE: [number, number, number] = [255, 255, 255];

export interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface BuildPrePlanPdfOptions {
  includeMapPage?: boolean;
  includeSupplementaryPages?: boolean;
  imageLoader?: (url: string | null | undefined) => Promise<LoadedImage | null>;
}

export const PDF_PAGE1_LAYOUT = {
  pageW: PAGE_W,
  pageH: PAGE_H,
  margin: MARGIN,
  contentW: CONTENT_W,
  headerY: MARGIN,
  headerH: 26,
  subHeaderY: MARGIN + 26 + 2,
  subHeaderH: 10,
  bodyStartY: MARGIN + 26 + 2 + 10 + 3,
} as const;

async function loadImageForPdf(url: string | null | undefined): Promise<LoadedImage | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = objectUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 800;
      canvas.height = img.naturalHeight || 600;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.9),
        width: canvas.width,
        height: canvas.height,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

function drawImageContain(
  doc: jsPDF,
  img: LoadedImage,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
) {
  const ratio = Math.min(boxW / Math.max(1, img.width), boxH / Math.max(1, img.height));
  const drawW = img.width * ratio;
  const drawH = img.height * ratio;
  const drawX = x + (boxW - drawW) / 2;
  const drawY = y + (boxH - drawH) / 2;
  doc.addImage(img.dataUrl, "JPEG", drawX, drawY, drawW, drawH);
}

function drawCfaLogoVector(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const pad = 1.0;
  const size = Math.max(4, Math.min(w, h) - pad * 2);
  const bx = x + (w - size) / 2;
  const by = y + (h - size) / 2;

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(size * 0.038);
  doc.rect(bx, by, size, size, "FD");

  // Authentic 5x3 CFA checkerboard
  const cell = size * 0.14;
  const startX = bx + size * 0.15;
  const startY = by + size * 0.114;
  doc.setFillColor(...BLACK);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      if ((row + col) % 2 === 0) {
        doc.rect(startX + col * cell, startY + row * cell, cell, cell, "F");
      }
    }
  }

  doc.setFont("helvetica", "bolditalic");
  let fontSize = size * 1.02;
  doc.setFontSize(fontSize);
  const textW = doc.getTextWidth("CFA");
  if (textW > size * 0.76 && textW > 0) {
    fontSize = fontSize * ((size * 0.74) / textW);
    doc.setFontSize(fontSize);
  }
  doc.setTextColor(...BLACK);
  doc.text("CFA", bx + size / 2, by + size * 0.875, { align: "center" });

  // Reset stroke & font so the thick logo frame never leaks into adjacent borders
  doc.setLineWidth(0.45);
  doc.setFont("helvetica", "normal");
}

function drawRepeatingBanner(doc: jsPDF, plan: PrePlanDetail): number {
  const bannerH = 19;
  const c1 = CONTENT_W * 0.08;
  const c2 = CONTENT_W * 0.55;
  const c3 = CONTENT_W * 0.27;
  const c4 = CONTENT_W * 0.1;

  doc.setLineWidth(0.45);
  doc.setDrawColor(...BLACK);

  // Fill background
  doc.setFillColor(...WHITE);
  doc.rect(MARGIN, MARGIN, c1, bannerH, "FD");
  doc.setFillColor(...GREY_HEADER);
  doc.rect(MARGIN + c1, MARGIN, c2 + c3 + c4, bannerH, "FD");

  // Dividers
  doc.line(MARGIN + c1, MARGIN, MARGIN + c1, MARGIN + bannerH);
  doc.line(MARGIN + c1 + c2, MARGIN, MARGIN + c1 + c2, MARGIN + bannerH);
  doc.line(MARGIN + c1 + c2 + c3, MARGIN, MARGIN + c1 + c2 + c3, MARGIN + bannerH);

  drawCfaLogoVector(doc, MARGIN + 1, MARGIN + 1, c1 - 2, bannerH - 2);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(...BLACK);
  const titleLines = doc.splitTextToSize(plan.premisesName.toUpperCase(), c2 - 6);
  doc.text(titleLines, MARGIN + c1 + c2 / 2, MARGIN + bannerH / 2 + 2 - (titleLines.length - 1) * 3, {
    align: "center",
  });

  doc.setFontSize(10);
  const addrLines = doc.splitTextToSize(plan.address.toUpperCase(), c3 - 6);
  doc.text(addrLines, MARGIN + c1 + c2 + c3 / 2, MARGIN + bannerH / 2 + 1 - (addrLines.length - 1) * 2, {
    align: "center",
  });

  doc.setFontSize(8.5);
  doc.setTextColor(...RED_TEXT);
  doc.text("Map Ref:", MARGIN + c1 + c2 + c3 + c4 / 2, MARGIN + 6.5, { align: "center" });
  doc.setFontSize(13.5);
  doc.setTextColor(...BLACK);
  doc.text((plan.mapRef || "-").toUpperCase(), MARGIN + c1 + c2 + c3 + c4 / 2, MARGIN + 14.5, {
    align: "center",
  });

  return MARGIN + bannerH + 3;
}

function wrapMultiline(doc: jsPDF, text: string, maxW: number): string[] {
  const paragraphs = (text || "").split(/\r?\n/);
  while (paragraphs.length > 0 && paragraphs[paragraphs.length - 1].trim() === "") {
    paragraphs.pop();
  }
  if (paragraphs.length === 0) return [""];
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const wrapped = doc.splitTextToSize(trimmed, maxW) as string[];
    if (wrapped.length === 0) {
      lines.push("");
    } else {
      lines.push(...wrapped);
    }
  }
  return lines.length > 0 ? lines : [""];
}

function drawLinesAtStep(
  doc: jsPDF,
  lines: string[],
  x: number,
  y: number,
  lineStep: number,
  align?: "center" | "left" | "right",
) {
  lines.forEach((line, idx) => {
    if (!line) return;
    const ly = y + idx * lineStep;
    if (align) {
      doc.text(line, x, ly, { align });
    } else {
      doc.text(line, x, ly);
    }
  });
}

function drawPhotoSlots(
  doc: jsPDF,
  photos: Array<{ caption?: string }>,
  imgs: Array<LoadedImage | null>,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const visibleSlots = photos
    .slice(0, 2)
    .map((photo, idx) => ({ photo, img: imgs[idx] ?? null }))
    .filter((slot): slot is { photo: { caption?: string }; img: LoadedImage } => slot.img !== null);

  if (visibleSlots.length === 0) return;

  const gap = 4;
  const slotW = visibleSlots.length === 2 ? (width - gap) / 2 : width;
  visibleSlots.forEach((slot, idx) => {
    const sx = x + idx * (slotW + gap);
    const caption = slot.photo.caption?.trim() || "";
    const capH = caption ? 4.5 : 0;
    const imgH = Math.max(8, height - capH);
    drawImageContain(doc, slot.img, sx, y, slotW, imgH);
    if (caption) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...BLACK);
      const clippedCap = (doc.splitTextToSize(caption, slotW - 2) as string[])[0] ?? "";
      if (clippedCap) {
        doc.text(clippedCap, sx + slotW / 2, y + height - 1.2, { align: "center" });
      }
    }
  });
}

function getLastTableFinalY(doc: jsPDF, fallbackY: number): number {
  return (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallbackY;
}

export async function buildPrePlanPdfDocument(
  plan: PrePlanDetail,
  options: BuildPrePlanPdfOptions = {},
): Promise<jsPDF> {
  const includeMapPage = options.includeMapPage ?? true;
  const includeSupplementaryPages = options.includeSupplementaryPages ?? true;
  const loadImg = options.imageLoader ?? loadImageForPdf;

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a3",
  });

  // Preload all images in parallel
  const [fipImgs, streetImgs, mapSnap] = await Promise.all([
    Promise.all(plan.firePanelPhotos.slice(0, 2).map((p) => loadImg(p.url))),
    Promise.all(plan.streetViewPhotos.slice(0, 2).map((p) => loadImg(p.url))),
    includeMapPage && plan.map?.enabled && plan.map?.includeInPrint
      ? loadImg(plan.map.snapshotUrl)
      : Promise.resolve(null),
  ]);

  // ===== PAGE 1: TACTICAL SUMMARY SHEET =====
  const hY = PDF_PAGE1_LAYOUT.headerY;
  const hH = PDF_PAGE1_LAYOUT.headerH;
  const w1 = CONTENT_W * 0.075;
  const w2 = CONTENT_W * 0.445;
  const w3 = CONTENT_W * 0.11;
  const w4 = CONTENT_W * 0.275;
  const w5 = CONTENT_W * 0.095;

  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.45);

  // Col 1: Logo
  doc.setFillColor(...WHITE);
  doc.rect(MARGIN, hY, w1, hH, "FD");
  drawCfaLogoVector(doc, MARGIN + 1, hY + 1, w1 - 2, hH - 2);

  // Col 2: Title
  doc.setFillColor(...GREY_HEADER);
  doc.rect(MARGIN + w1, hY, w2, hH, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...BLACK);
  const p1Title = doc.splitTextToSize(plan.premisesName.toUpperCase(), w2 - 8);
  doc.text(p1Title, MARGIN + w1 + w2 / 2, hY + hH / 2 + 2 - (p1Title.length - 1) * 3.5, {
    align: "center",
  });

  // Col 3: KEYS + ALARM NO
  const c3X = MARGIN + w1 + w2;
  doc.setFillColor(...RED_KEY);
  doc.rect(c3X, hY, w3, 4.2, "FD");
  doc.setFontSize(7.5);
  doc.setTextColor(...WHITE);
  doc.text("KEYS", c3X + w3 / 2, hY + 3.1, { align: "center" });

  const keyBoxY = hY + 4.2;
  const keyBoxH = 12.6;
  const keyLeftW = w3 * 0.58;
  const keyRightW = w3 - keyLeftW;

  doc.setFillColor(...WHITE);
  doc.rect(c3X, keyBoxY, keyLeftW, keyBoxH, "FD");
  const pegDisplay = plan.keyPegLabel || plan.linkedKey?.pegNumber || "N/A";
  const keyItems =
    plan.keyItemsSummary && plan.keyItemsSummary.length > 0
      ? plan.keyItemsSummary
      : plan.linkedKey?.itemTypes ?? [];
  const keyLines = [pegDisplay, keyItems[0] ?? "", keyItems[1] ?? "", keyItems[2] ?? ""];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...BLACK);
  for (let i = 0; i < 4; i++) {
    const ry = keyBoxY + i * (keyBoxH / 4);
    if (i > 0) doc.line(c3X, ry, c3X + keyLeftW, ry);
    const rawKeyLine = keyLines[i]?.trim().toUpperCase();
    if (rawKeyLine) {
      const clippedKeyLine = (doc.splitTextToSize(rawKeyLine, keyLeftW - 2) as string[])[0] ?? "";
      if (clippedKeyLine) {
        doc.text(clippedKeyLine, c3X + 1, ry + 2.3);
      }
    }
  }

  doc.setFillColor(...RED_KEY);
  doc.rect(c3X + keyLeftW, keyBoxY, keyRightW, keyBoxH, "FD");
  doc.setFontSize(18);
  doc.setTextColor(...WHITE);
  doc.text(plan.hasKeys ? "Y" : "N", c3X + keyLeftW + keyRightW / 2, keyBoxY + 9, {
    align: "center",
  });

  const alarmBoxY = keyBoxY + keyBoxH;
  const alarmBoxH = hH - 4.2 - keyBoxH;
  doc.setFillColor(...GREY_HEADER);
  doc.rect(c3X, alarmBoxY, w3, alarmBoxH, "FD");
  doc.setFontSize(7);
  doc.setTextColor(...BLACK);
  doc.text("ALARM NO", c3X + w3 / 2, alarmBoxY + 3.2, { align: "center" });
  doc.setFontSize(11);
  doc.setTextColor(...RED_TEXT);
  doc.text((plan.alarmNumber || "N/A").toUpperCase(), c3X + w3 / 2, alarmBoxY + 7.8, {
    align: "center",
  });

  // Col 4: Address + Door Codes + ASE
  const c4X = c3X + w3;
  doc.setFillColor(...GREY_HEADER);
  doc.rect(c4X, hY, w4, hH, "FD");
  doc.line(c4X, hY + 12.5, c4X + w4, hY + 12.5);
  doc.setFontSize(9.5);
  doc.setTextColor(...BLACK);
  const c4Addr = doc.splitTextToSize(plan.address.toUpperCase(), w4 - 6);
  doc.text(c4Addr, c4X + w4 / 2, hY + 6.5 - (c4Addr.length - 1) * 2, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  const accessLbl = `${plan.accessCodeLabel ?? "DOOR CODES"}:`;
  doc.setTextColor(...RED_TEXT);
  doc.text(accessLbl, c4X + 2.5, hY + 17.5);
  const accessValX = c4X + 2.5 + doc.getTextWidth(accessLbl) + 2;
  const accessValMaxW = Math.max(8, c4X + w4 - 2 - accessValX);
  const clippedDoorCodes =
    (doc.splitTextToSize((plan.doorCodes || "").toUpperCase(), accessValMaxW) as string[])[0] ?? "";
  doc.setTextColor(...BLACK);
  doc.text(clippedDoorCodes, accessValX, hY + 17.5);

  doc.setTextColor(...RED_TEXT);
  doc.text("ASE No.", c4X + 2.5, hY + 23);
  const aseValX = c4X + 2.5 + doc.getTextWidth("ASE No.") + 2;
  const aseValMaxW = Math.max(8, c4X + w4 - 2 - aseValX);
  if (plan.isAlarmedPremises && plan.aseNumber) {
    doc.setTextColor(...BLACK);
    const clippedAse =
      (doc.splitTextToSize(plan.aseNumber.toUpperCase(), aseValMaxW) as string[])[0] ?? "";
    doc.text(clippedAse, aseValX, hY + 23);
  } else {
    doc.setTextColor(...RED_TEXT);
    const clippedNoAse =
      (doc.splitTextToSize("NOT AN ALARMED PREMISES", aseValMaxW) as string[])[0] ??
      "NOT AN ALARMED PREMISES";
    doc.text(clippedNoAse, aseValX, hY + 23);
  }

  // Col 5: Map Ref
  const c5X = c4X + w4;
  doc.setFillColor(...GREY_HEADER);
  doc.rect(c5X, hY, w5, hH, "FD");
  doc.setFontSize(8.5);
  doc.setTextColor(...RED_TEXT);
  doc.text("Map Ref:", c5X + w5 / 2, hY + 8, { align: "center" });
  doc.setFontSize(14);
  doc.setTextColor(...BLACK);
  doc.text((plan.mapRef || "-").toUpperCase(), c5X + w5 / 2, hY + 17, { align: "center" });

  // Sub-header row: BRIGADE AREA + RESPONSE
  const subY = PDF_PAGE1_LAYOUT.subHeaderY;
  const subH = PDF_PAGE1_LAYOUT.subHeaderH;
  const sb1 = CONTENT_W * 0.195;
  const sb2 = CONTENT_W * 0.325;
  const sb3 = CONTENT_W * 0.11;

  doc.setFillColor(...GREY_HEADER);
  doc.rect(MARGIN, subY, sb1, subH, "FD");
  doc.setFontSize(9.5);
  doc.setTextColor(...BLACK);
  doc.text("BRIGADE AREA", MARGIN + sb1 / 2, subY + 6.5, { align: "center" });

  doc.setFillColor(...WHITE);
  doc.rect(MARGIN + sb1, subY, sb2, subH, "FD");
  doc.setTextColor(...RED_TEXT);
  doc.text((plan.brigadeArea || "-").toUpperCase(), MARGIN + sb1 + sb2 / 2, subY + 6.5, {
    align: "center",
  });

  doc.setFillColor(...GREY_HEADER);
  doc.rect(MARGIN + sb1 + sb2, subY, sb3, 5, "FD");
  doc.setTextColor(...BLACK);
  doc.text("RESPONSE", MARGIN + sb1 + sb2 + sb3 / 2, subY + 3.6, { align: "center" });

  doc.setFillColor(...WHITE);
  doc.rect(MARGIN + sb1 + sb2, subY + 5, sb3, 5, "FD");
  doc.setTextColor(...RED_TEXT);
  doc.text((plan.responseCode || "-").toUpperCase(), MARGIN + sb1 + sb2 + sb3 / 2, subY + 8.7, {
    align: "center",
  });

  // Left Column Tables
  const leftW = CONTENT_W * 0.535;
  const rightX = MARGIN + leftW + 8;
  const rightW = CONTENT_W - leftW - 8;

  let curY = PDF_PAGE1_LAYOUT.bodyStartY;

  // APPLIANCES
  const applianceBody = [
    ["PUMPER", plan.appliances.pumper.toUpperCase()],
    ["2ND PUMP", plan.appliances.secondPump.toUpperCase()],
    ["3RD PUMP", plan.appliances.thirdPump.toUpperCase()],
    ...(plan.appliances.extra ?? []).map((e) => [e.label.toUpperCase(), e.location.toUpperCase()]),
  ];
  autoTable(doc, {
    startY: curY,
    margin: { left: MARGIN, right: PAGE_W - MARGIN - leftW },
    tableWidth: leftW,
    theme: "grid",
    head: [["APPLIANCES", "ON SCENE LOCATION"]],
    body: applianceBody,
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 1.2,
      lineColor: BLACK,
      lineWidth: 0.25,
      textColor: BLACK,
    },
    headStyles: {
      fillColor: GREY_HEADER,
      textColor: BLACK,
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: leftW * 0.38, fontStyle: "bold", halign: "left" },
      1: { cellWidth: leftW * 0.62, halign: "center" },
    },
  });
  curY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? curY) + 2.5;

  // ESCALATION CONSIDERATIONS
  const escalationBody = [
    ["Pumpers/Tankers", plan.escalation.pumpersTankers.toUpperCase()],
    ["Aerials", plan.escalation.aerials.toUpperCase()],
    ["MCV/FCV", plan.escalation.mcvFcv.toUpperCase()],
    ["Specialist Appliance", plan.escalation.specialistAppliance.toUpperCase()],
    ["Staging Area", plan.escalation.stagingArea.toUpperCase()],
    ["Road Closures/Traffic Management", plan.escalation.roadClosures.toUpperCase()],
  ];
  autoTable(doc, {
    startY: curY,
    margin: { left: MARGIN, right: PAGE_W - MARGIN - leftW },
    tableWidth: leftW,
    theme: "grid",
    head: [["ESCALATION CONSIDERATIONS", "ON SCENE LOCATION"]],
    body: escalationBody,
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 1.15,
      lineColor: BLACK,
      lineWidth: 0.25,
      textColor: BLACK,
    },
    headStyles: {
      fillColor: GREY_HEADER,
      textColor: BLACK,
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: leftW * 0.38, fontStyle: "bold", halign: "left" },
      1: { cellWidth: leftW * 0.62, halign: "center" },
    },
  });
  curY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? curY) + 2.5;

  // Blue-Sidebar Matrix
  const labelW = leftW * 0.23;
  const valW = leftW - labelW;
  const alarmW = leftW * 0.2;
  const midW = leftW - labelW - alarmW;
  const matrixTop = curY;

  const drawSidebarRow = (
    label: string,
    rowH: number,
    drawContent: (contentX: number, contentY: number) => void,
  ) => {
    doc.setFillColor(...BLUE_SIDEBAR);
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.35);
    doc.rect(MARGIN, curY, labelW, rowH, "FD");
    doc.setFillColor(...WHITE);
    doc.rect(MARGIN + labelW, curY, valW, rowH, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...WHITE);
    const lblLines = doc.splitTextToSize(label, labelW - 3);
    doc.text(lblLines, MARGIN + labelW / 2, curY + rowH / 2 + 1.2 - (lblLines.length - 1) * 1.8, {
      align: "center",
    });

    doc.setTextColor(...BLACK);
    drawContent(MARGIN + labelW, curY);
    curY += rowH;
  };

  // TYPE OF BUSINESS
  drawSidebarRow("TYPE OF BUSINESS", 7.5, (cx, cy) => {
    doc.setFillColor(...YELLOW_FILL);
    doc.rect(cx, cy, midW, 7.5, "FD");
    doc.setFillColor(...BLUE_SIDEBAR);
    doc.rect(cx + midW, cy, alarmW, 7.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(...BLACK);
    doc.text((plan.businessType || "-").toUpperCase(), cx + midW / 2, cy + 5, {
      align: "center",
    });
    doc.text("Alarm Type", cx + midW + alarmW / 2, cy + 5, { align: "center" });
  });

  // FIP LOCATION + Alarm Type Checkboxes
  drawSidebarRow("FIP LOCATION", 21, (cx, cy) => {
    doc.setFillColor(...WHITE);
    doc.rect(cx, cy, midW, 21, "FD");
    doc.setFillColor(...YELLOW_FILL);
    doc.rect(cx + midW, cy, alarmW, 21, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...BLACK);
    const fipText =
      plan.fipLocation.trim() ||
      (plan.isAlarmedPremises ? "-" : "NOT AN ALARMED PREMISES");
    const fipLines = doc.splitTextToSize(fipText.toUpperCase(), midW - 6);
    doc.text(fipLines, cx + midW / 2, cy + 10.5 - (fipLines.length - 1) * 2.2, {
      align: "center",
    });

    const checks: Array<[string, boolean]> = [
      ["Smoke", plan.alarmTypes.smoke],
      ["Thermal", plan.alarmTypes.thermal],
      ["Sprinkler", plan.alarmTypes.sprinkler],
      ["VESDA", plan.alarmTypes.vesda],
      ["Gas Suppression", plan.alarmTypes.gasSuppression],
    ];
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    checks.forEach(([lbl, checked], i) => {
      const yy = cy + 2 + i * 3.8;
      doc.setFillColor(...WHITE);
      doc.rect(cx + midW + 2, yy, 2.7, 2.7, "FD");
      if (checked) {
        doc.setLineWidth(0.45);
        doc.line(cx + midW + 2.4, yy + 1.4, cx + midW + 3.2, yy + 2.3);
        doc.line(cx + midW + 3.2, yy + 2.3, cx + midW + 4.4, yy + 0.5);
        doc.setLineWidth(0.35);
      }
      doc.text(lbl, cx + midW + 6, yy + 2.2);
    });
  });

  // SERVICES
  const lblCol = valW * 0.36;
  const serviceInputRows: Array<[string, string]> = [
    ["Main Switch Board:", plan.services.mainSwitchBoard],
    ["Gas Isolation:", plan.services.gasIsolation],
    ["Water Isolation Point:", plan.services.waterIsolation],
  ];
  if (plan.services.solarPvIsolation) {
    serviceInputRows.push(["PV / Solar Isolation:", plan.services.solarPvIsolation]);
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  const serviceMaxW = valW - lblCol - 3;
  const wrappedServices = serviceInputRows.map(([k, v]) => ({
    label: k,
    lines: wrapMultiline(doc, v.toUpperCase(), serviceMaxW),
  }));
  const totalServiceLines = wrappedServices.reduce((acc, row) => acc + row.lines.length, 0);
  const serviceLineStep = 3.6;
  const servicesH = Math.max(serviceInputRows.length * 3.8 + 2.6, totalServiceLines * serviceLineStep + 2.8);
  drawSidebarRow("SERVICES", servicesH, (cx, cy) => {
    let yy = cy + 3.8;
    doc.setFontSize(7.8);
    for (const row of wrappedServices) {
      doc.setFont("helvetica", "bold");
      doc.text(row.label, cx + 2, yy);
      doc.setFont("helvetica", "normal");
      drawLinesAtStep(doc, row.lines, cx + lblCol, yy, serviceLineStep);
      yy += Math.max(serviceLineStep, row.lines.length * serviceLineStep);
    }
  });

  // OCCUPANCY: staff, then one row per other occupant type
  const occupancyRows = [
    { label: "Staff", bh: plan.occupancy.staffBh, ah: plan.occupancy.staffAh },
    ...occupantTypes(plan.occupancy),
  ];
  const occupancyRowH = 5.25;
  const occupancyH = occupancyRows.length * occupancyRowH;
  drawSidebarRow("OCCUPANCY", occupancyH, (cx, cy) => {
    const c1 = valW * 0.22;
    const c2 = valW * 0.28;
    const c3 = valW * 0.22;
    for (let i = 1; i < occupancyRows.length; i++) {
      doc.line(cx, cy + i * occupancyRowH, cx + valW, cy + i * occupancyRowH);
    }
    doc.line(cx + c1, cy, cx + c1, cy + occupancyH);
    doc.line(cx + c1 + c2, cy, cx + c1 + c2, cy + occupancyH);
    doc.line(cx + c1 + c2 + c3, cy, cx + c1 + c2 + c3, cy + occupancyH);

    doc.setFontSize(7.8);
    occupancyRows.forEach((row, i) => {
      const y = cy + i * occupancyRowH + 3.7;
      doc.setFont("helvetica", "bold");
      doc.text(`${row.label} (BH)`, cx + 1.5, y);
      doc.text(`${row.label} (AH)`, cx + c1 + c2 + 1.5, y);
      doc.setFont("helvetica", "normal");
      doc.text(row.bh, cx + c1 + 1.5, y);
      doc.text(row.ah, cx + c1 + c2 + c3 + 1.5, y);
    });
  });

  // SPECIAL INFO
  const visibleSpecial = plan.specialInfo.slice(0, 6);
  doc.setFontSize(7.8);
  const wrappedSpecial = visibleSpecial.map((item) => {
    doc.setFont("helvetica", item.highlight ? "bold" : "normal");
    return {
      highlight: item.highlight,
      lines: wrapMultiline(doc, item.text, valW - 6),
    };
  });
  const totalSpecialLines = wrappedSpecial.reduce((acc, s) => acc + s.lines.length, 0);
  const specialLineStep = 3.5;
  const specialH = Math.max(13, totalSpecialLines * specialLineStep + 4);
  drawSidebarRow("SPECIAL INFO", specialH, (cx, cy) => {
    if (visibleSpecial.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.text("-", cx + valW / 2, cy + specialH / 2 + 1, { align: "center" });
      return;
    }
    const lineCount = Math.max(1, totalSpecialLines);
    let yy = cy + specialH / 2 - ((lineCount - 1) * specialLineStep - 2.1) / 2;
    doc.setFontSize(7.8);
    for (const item of wrappedSpecial) {
      doc.setFont("helvetica", item.highlight ? "bold" : "normal");
      doc.setTextColor(...(item.highlight ? RED_TEXT : BLACK));
      drawLinesAtStep(doc, item.lines, cx + valW / 2, yy, specialLineStep, "center");
      yy += item.lines.length * specialLineStep;
    }
    doc.setTextColor(...BLACK);
  });

  // CONTACTS
  const contactInputItems: Array<[string, string]> = [
    ["Business Hours:", formatContactLines(contactPeople(plan.contacts, "businessHours"))],
    ["After Hours:", formatContactLines(contactPeople(plan.contacts, "afterHours"))],
    ["Security:", formatContactLines(contactPeople(plan.contacts, "security"))],
  ];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.8);
  const contactMaxW = valW - lblCol - 3;
  const wrappedContacts = contactInputItems.map(([k, v]) => ({
    label: k,
    lines: wrapMultiline(doc, v, contactMaxW),
  }));
  const totalContactLines = wrappedContacts.reduce((acc, c) => acc + c.lines.length, 0);
  const contactLineStep = 3.6;
  const contactsH = Math.max(15.5, totalContactLines * contactLineStep + 3.2);
  drawSidebarRow("CONTACTS", contactsH, (cx, cy) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    let yy = cy + 4;
    for (const row of wrappedContacts) {
      doc.text(row.label, cx + 2, yy);
      drawLinesAtStep(doc, row.lines, cx + lblCol, yy, contactLineStep);
      yy += Math.max(contactLineStep, row.lines.length * contactLineStep);
    }
  });

  // WATER SUPPLY geometry (computed before HAZARDS so HAZARDS fills remaining height)
  const waterInputRows: Array<[string, string]> = [
    ["Primary Main Location", plan.waterSupply.primaryMain],
    ["Secondary Main Location", plan.waterSupply.secondaryMain],
    ["Ring Main Location", plan.waterSupply.ringMain],
    ["Other", plan.waterSupply.other],
  ];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  const waterMaxW = valW - lblCol - 3;
  const wrappedWater = waterInputRows.map(([k, v]) => ({
    label: k,
    lines: wrapMultiline(doc, v, waterMaxW),
  }));
  const totalWaterLines = wrappedWater.reduce((acc, w) => acc + w.lines.length, 0);
  const waterLineStep = 3.6;
  const waterH = Math.max(17.5, totalWaterLines * waterLineStep + 2.8);

  const bottomLimit = PAGE_H - MARGIN;
  const hazardsH = Math.max(24, bottomLimit - curY - waterH);

  drawSidebarRow("HAZARDS", hazardsH, (cx, cy) => {
    const colW = [valW * 0.34, valW * 0.16, valW * 0.34, valW * 0.16];
    doc.setFillColor(...GREY_HEADER);
    doc.rect(cx, cy, valW, 5, "FD");
    let xx = cx;
    const headers = ["Product", "Quantity", "Location", "HB76 #"];
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    headers.forEach((h, i) => {
      if (i > 0) doc.line(xx, cy, xx, cy + 5);
      doc.text(h, xx + 1.5, cy + 3.5);
      xx += colW[i];
    });

    const hazardsNoteLines = plan.hazardsNote
      ? wrapMultiline(doc, plan.hazardsNote.toUpperCase(), valW - 4)
      : [];
    const noteReserveH = hazardsNoteLines.length > 0 ? hazardsNoteLines.length * 3.4 + 2 : 0;
    const rowStopY = cy + hazardsH - noteReserveH - 1.5;

    let yy = cy + 8.5;
    for (const row of plan.hazards.slice(0, 8)) {
      if (yy > rowStopY) break;
      doc.setFont("helvetica", "bold");
      const prod = (doc.splitTextToSize(row.product.toUpperCase(), colW[0] - 3) as string[])[0] ?? "";
      doc.text(prod, cx + 1.5, yy);

      doc.setFont("helvetica", "normal");
      const qty = (doc.splitTextToSize(row.quantity, colW[1] - 3) as string[])[0] ?? "";
      doc.text(qty, cx + colW[0] + 1.5, yy);

      const loc = (doc.splitTextToSize(row.location.toUpperCase(), colW[2] - 3) as string[])[0] ?? "";
      doc.text(loc, cx + colW[0] + colW[1] + 1.5, yy);

      doc.setFont("helvetica", "bold");
      const hb = (doc.splitTextToSize(row.hb76, colW[3] - 3) as string[])[0] ?? "";
      doc.text(hb, cx + colW[0] + colW[1] + colW[2] + 1.5, yy);
      yy += 3.8;
    }

    if (hazardsNoteLines.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(...RED_TEXT);
      const noteStartY = cy + hazardsH - hazardsNoteLines.length * 3.4 + 1.4;
      drawLinesAtStep(doc, hazardsNoteLines, cx + valW / 2, noteStartY, 3.4, "center");
      doc.setTextColor(...BLACK);
    }
  });

  // WATER SUPPLY
  drawSidebarRow("WATER SUPPLY", waterH, (cx, cy) => {
    let yy = cy + 3.8;
    doc.setFontSize(7.8);
    for (const row of wrappedWater) {
      doc.setFont("helvetica", "bold");
      doc.text(row.label, cx + 2, yy);
      doc.setFont("helvetica", "normal");
      drawLinesAtStep(doc, row.lines, cx + lblCol, yy, waterLineStep);
      yy += Math.max(waterLineStep, row.lines.length * waterLineStep);
    }
  });

  // Outer strong border around blue matrix
  doc.setLineWidth(0.5);
  doc.rect(MARGIN, matrixTop, leftW, curY - matrixTop, "S");

  // Right Column on Page 1 (aligned with left bodyStartY below sub-header / RESPONSE box)
  let rightY = PDF_PAGE1_LAYOUT.bodyStartY;
  const stampH = 14;
  const rightContentBottom = PAGE_H - MARGIN - stampH - 4;
  const streetHeaderOverhead = 7 + (plan.streetViewCaption ? 5 : 0) + 4;

  if (plan.showFirePanelSection) {
    doc.setFillColor(...GREY_HEADER);
    doc.setLineWidth(0.45);
    doc.rect(rightX, rightY, rightW, 5.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...BLACK);
    doc.text("VIEW OF FIRE PANEL", rightX + rightW / 2, rightY + 3.8, { align: "center" });
    rightY += 7;

    if (plan.firePanelCaption) {
      doc.setFontSize(8.5);
      doc.text(plan.firePanelCaption, rightX + rightW / 2, rightY + 2, { align: "center" });
      rightY += 5;
    }

    const panelImgH = Math.min(88, Math.max(40, (rightContentBottom - rightY - streetHeaderOverhead) * 0.48));
    drawPhotoSlots(doc, plan.firePanelPhotos, fipImgs, rightX, rightY, rightW, panelImgH);
    rightY += panelImgH + 4;
  }

  // Street View section
  doc.setFillColor(...GREY_HEADER);
  doc.setLineWidth(0.45);
  doc.rect(rightX, rightY, rightW, 5.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...BLACK);
  doc.text("STREET VIEW OF PREMISE", rightX + rightW / 2, rightY + 3.8, { align: "center" });
  rightY += 7;

  if (plan.streetViewCaption) {
    doc.setFontSize(8.5);
    doc.text(plan.streetViewCaption, rightX + rightW / 2, rightY + 2, { align: "center" });
    rightY += 5;
  }

  const streetImgH = Math.max(30, rightContentBottom - rightY);
  drawPhotoSlots(doc, plan.streetViewPhotos, streetImgs, rightX, rightY, rightW, streetImgH);

  // Bottom-Right Review Stamp
  const stampW = rightW * 0.7;
  const stampX = PAGE_W - MARGIN - stampW;
  const stampY = PAGE_H - MARGIN - stampH;
  const sc = [stampW * 0.32, stampW * 0.38, stampW * 0.3];

  doc.setFillColor(...GREY_HEADER);
  doc.rect(stampX, stampY, stampW, 5.5, "FD");
  doc.setFillColor(...WHITE);
  doc.rect(stampX, stampY + 5.5, stampW, 8.5, "FD");
  doc.line(stampX + sc[0], stampY, stampX + sc[0], stampY + stampH);
  doc.line(stampX + sc[0] + sc[1], stampY, stampX + sc[0] + sc[1], stampY + stampH);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("Date Checked", stampX + 2, stampY + 3.8);
  doc.text("Checked By:", stampX + sc[0] + 2, stampY + 3.8);
  doc.text("Review Date", stampX + sc[0] + sc[1] + 2, stampY + 3.8);

  doc.setFontSize(8.5);
  doc.text(formatPrePlanDate(plan.dateChecked) || "-", stampX + sc[0] / 2, stampY + 11, {
    align: "center",
  });
  doc.text((plan.checkedByName || "-").toUpperCase(), stampX + sc[0] + sc[1] / 2, stampY + 11, {
    align: "center",
  });
  doc.text(
    formatPrePlanDate(plan.reviewDate) || "-",
    stampX + sc[0] + sc[1] + sc[2] / 2,
    stampY + 11,
    { align: "center" },
  );

  // ===== PAGE 2: TACTICAL SITE MAP =====
  if (includeMapPage && plan.map?.enabled && plan.map?.includeInPrint) {
    doc.addPage("a3", "landscape");
    let mapY = drawRepeatingBanner(doc, plan);

    doc.setFillColor(...GREY_HEADER);
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.45);
    doc.rect(MARGIN, mapY, CONTENT_W, 7, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...BLACK);
    doc.text((plan.map.title || "SITE TACTICAL MAP").toUpperCase(), MARGIN + 3, mapY + 4.8);
    if (plan.map.routeNotes) {
      doc.setFontSize(8.5);
      doc.setTextColor(...RED_TEXT);
      doc.text(plan.map.routeNotes, MARGIN + CONTENT_W - 3, mapY + 4.8, { align: "right" });
    }
    mapY += 9;

    const legend = collectUsedLegendItems(plan.map.annotations);
    const hasLegend =
      legend.markers.length > 0 || legend.lines.length > 0 || legend.polygons.length > 0;
    const legendH = hasLegend ? 22 : 0;
    const mapBoxH = PAGE_H - MARGIN - mapY - (legendH ? legendH + 3 : 0);

    doc.setDrawColor(...BLACK);
    doc.rect(MARGIN, mapY, CONTENT_W, mapBoxH, "S");
    if (mapSnap) {
      drawImageContain(doc, mapSnap, MARGIN + 1, mapY + 1, CONTENT_W - 2, mapBoxH - 2);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(120, 120, 120);
      doc.text("Map snapshot not generated yet.", PAGE_W / 2, mapY + mapBoxH / 2, {
        align: "center",
      });
    }

    if (hasLegend) {
      const ly = mapY + mapBoxH + 3;
      doc.setFillColor(...WHITE);
      doc.setDrawColor(...BLACK);
      doc.rect(MARGIN, ly, CONTENT_W, legendH, "FD");

      let lx = MARGIN + 4;
      let rowY = ly + 6;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.8);

      for (const cat of legend.markers) {
        const meta = TACTICAL_MARKER_META[cat];
        if (lx > PAGE_W - MARGIN - 55) {
          lx = MARGIN + 4;
          rowY += 7.5;
        }
        doc.setFillColor(meta.fillColor);
        doc.setDrawColor(meta.strokeColor);
        doc.circle(lx + 2, rowY - 1, 2.2, "FD");
        doc.setTextColor(...BLACK);
        doc.text(`${meta.shortCode}: ${meta.label.toUpperCase()}`, lx + 5.5, rowY);
        lx += doc.getTextWidth(`${meta.shortCode}: ${meta.label.toUpperCase()}`) + 11;
      }

      for (const style of legend.lines) {
        const meta = TACTICAL_LINE_META[style];
        if (lx > PAGE_W - MARGIN - 55) {
          lx = MARGIN + 4;
          rowY += 7.5;
        }
        doc.setDrawColor(meta.color);
        doc.setLineWidth(1.1);
        doc.line(lx, rowY - 1, lx + 6, rowY - 1);
        doc.setLineWidth(0.35);
        doc.setTextColor(...BLACK);
        doc.text(meta.label.toUpperCase(), lx + 8, rowY);
        lx += doc.getTextWidth(meta.label.toUpperCase()) + 14;
      }

      for (const style of legend.polygons) {
        const meta = TACTICAL_POLYGON_META[style];
        if (lx > PAGE_W - MARGIN - 55) {
          lx = MARGIN + 4;
          rowY += 7.5;
        }
        doc.setFillColor(meta.fillColor);
        doc.setDrawColor(meta.strokeColor);
        doc.rect(lx, rowY - 3, 4.5, 3, "FD");
        doc.setTextColor(...BLACK);
        doc.text(meta.label.toUpperCase(), lx + 6.5, rowY);
        lx += doc.getTextWidth(meta.label.toUpperCase()) + 12;
      }
    }
  }

  // ===== PAGES 3+: SUPPLEMENTARY PAGES =====
  if (includeSupplementaryPages) {
    for (const page of plan.pages) {
      doc.addPage("a3", "landscape");
      let py = drawRepeatingBanner(doc, plan);

      if (page.title) {
        doc.setFillColor(...GREY_HEADER);
        doc.setDrawColor(...BLACK);
        doc.setLineWidth(0.45);
        doc.rect(MARGIN, py, CONTENT_W, 7, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(...BLACK);
        const titleText = page.title.toUpperCase();
        doc.text(titleText, MARGIN + 3, py + 4.8);
        if (page.notes?.trim()) {
          const titleW = doc.getTextWidth(titleText);
          doc.setFont("helvetica", "bold");
          doc.setFontSize(8.5);
          const noteMaxW = Math.max(40, CONTENT_W - titleW - 12);
          const clippedNote = (doc.splitTextToSize(page.notes.trim(), noteMaxW) as string[])[0] ?? "";
          if (clippedNote) {
            doc.text(clippedNote, MARGIN + CONTENT_W - 3, py + 4.8, { align: "right" });
          }
        }
        py += 9;
      }

      if (page.layout === "chemical-manifest" && page.chemicals && page.chemicals.length > 0) {
        const chemRows = page.chemicals.map((c) => [
          c.chemical,
          c.location,
          c.hazardClass,
          c.packingGroup,
          c.maxQty,
        ]);
        const head = [["Chemical", "Location", "Class", "Package group", "Max qty"]];
        if (chemRows.length > 8) {
          const splitAt = Math.ceil(chemRows.length / 2);
          const leftRows = chemRows.slice(0, splitAt);
          const rightRows = chemRows.slice(splitAt);
          const gap = 5;
          const halfW = (CONTENT_W - gap) / 2;
          const splitTableCommon = {
            startY: py,
            tableWidth: halfW,
            head,
            theme: "grid" as const,
            styles: {
              font: "helvetica",
              fontSize: 7.5,
              cellPadding: 1.2,
              lineColor: BLACK,
              lineWidth: 0.25,
              textColor: BLACK,
              halign: "center" as const,
            },
            headStyles: {
              fillColor: GREY_HEADER,
              textColor: BLACK,
              fontStyle: "bold" as const,
            },
          };
          autoTable(doc, {
            ...splitTableCommon,
            margin: { left: MARGIN, right: PAGE_W - MARGIN - halfW },
            body: leftRows,
          });
          const leftFinalY = getLastTableFinalY(doc, py);
          autoTable(doc, {
            ...splitTableCommon,
            margin: { left: MARGIN + halfW + gap, right: MARGIN },
            body: rightRows,
          });
          const rightFinalY = getLastTableFinalY(doc, py);
          py = Math.max(leftFinalY, rightFinalY) + 4;
        } else {
          autoTable(doc, {
            startY: py,
            margin: { left: MARGIN, right: MARGIN },
            head,
            body: chemRows,
            theme: "grid",
            styles: {
              font: "helvetica",
              fontSize: 8,
              cellPadding: 1.5,
              lineColor: BLACK,
              lineWidth: 0.25,
              textColor: BLACK,
              halign: "center",
            },
            headStyles: {
              fillColor: GREY_HEADER,
              textColor: BLACK,
              fontStyle: "bold",
            },
          });
          py = getLastTableFinalY(doc, py) + 4;
        }
      }

      const imgs = await Promise.all(page.items.map((item) => loadImg(item.url)));
      const availH = PAGE_H - MARGIN - py;

      if ((page.layout === "single" || page.layout === "chemical-manifest") && imgs[0]) {
        drawImageContain(doc, imgs[0], MARGIN, py, CONTENT_W, availH - 6);
        if (page.items[0]?.caption) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(9.5);
          doc.setTextColor(...BLACK);
          doc.text(page.items[0].caption, PAGE_W / 2, PAGE_H - MARGIN - 1.5, { align: "center" });
        }
      } else if (page.layout === "two-column") {
        const colW = (CONTENT_W - 6) / 2;
        imgs.slice(0, 2).forEach((img, idx) => {
          if (!img) return;
          const ix = MARGIN + idx * (colW + 6);
          drawImageContain(doc, img, ix, py, colW, availH - 7);
          const cap = page.items[idx]?.caption;
          if (cap) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(9);
            doc.text(cap, ix + colW / 2, PAGE_H - MARGIN - 2, { align: "center" });
          }
        });
      } else if (page.layout === "grid-4" || page.layout === "grid-6") {
        const cols = page.layout === "grid-6" ? 3 : 2;
        const rows = 2;
        const gap = 5;
        const cellW = (CONTENT_W - gap * (cols - 1)) / cols;
        const cellH = (availH - gap * (rows - 1)) / rows;

        imgs.slice(0, cols * rows).forEach((img, idx) => {
          if (!img) return;
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const ix = MARGIN + col * (cellW + gap);
          const iy = py + row * (cellH + gap);
          drawImageContain(doc, img, ix, iy, cellW, cellH - 6);
          const cap = page.items[idx]?.caption;
          if (cap) {
            doc.setFont("helvetica", "bold");
            doc.setFontSize(8.5);
            doc.text(cap, ix + cellW / 2, iy + cellH - 1.5, { align: "center" });
          }
        });
      }
    }
  }

  return doc;
}

export async function exportPrePlanToPdf(
  plan: PrePlanDetail,
  options: { includeMapPage?: boolean; includeSupplementaryPages?: boolean } = {},
): Promise<void> {
  const doc = await buildPrePlanPdfDocument(plan, options);
  const safeName = plan.premisesName
    .replace(/[^a-zA-Z0-9 _-]+/g, "")
    .trim()
    .replace(/\s+/g, " ");
  doc.save(`${safeName || "Pre-Plan"} - PRE PLAN.pdf`);
}
