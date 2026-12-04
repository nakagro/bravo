import { Fragment } from "react";
import {
  formatPrePlanDate,
  TACTICAL_LINE_META,
  TACTICAL_MARKER_META,
  TACTICAL_POLYGON_META,
} from "../constants";
import { collectUsedLegendItems } from "../map/mapStyles";
import type { PrePlanDetail, PrePlanPageData } from "../types";
import { CfaLogo, TacticalMarkerSymbol } from "./CfaLogo";
import { contactPeople, formatContactLines, occupantTypes } from "../utils/occupancyContacts";

export interface PrePlanPrintSheetProps {
  plan: PrePlanDetail;
  includeMapPage?: boolean;
  includeSupplementaryPages?: boolean;
}

function AlarmCheckbox({ label, checked }: { label: string; checked: boolean }) {
  return (
    <div className="flex items-center gap-[4px] leading-[1.25] text-[8.5pt] text-black">
      <span
        className="inline-flex items-center justify-center w-[10px] h-[10px] border border-black bg-white text-[8pt] font-bold leading-none shrink-0"
      >
        {checked ? "✓" : ""}
      </span>
      <span className="truncate">{label}</span>
    </div>
  );
}

function RepeatingBanner({ plan }: { plan: PrePlanDetail }) {
  return (
    <div
      className="grid border-[1.5px] border-black bg-[#D9D9D9] text-black"
      style={{ gridTemplateColumns: "8% 55% 27% 10%" }}
    >
      <div className="bg-white border-r border-black flex items-center justify-center p-[2.5mm]">
        <CfaLogo className="h-[13mm] w-[13mm]" />
      </div>
      <div className="border-r border-black flex items-center justify-center px-[4mm] text-center">
        <span className="text-[19pt] font-bold uppercase leading-[1.1] tracking-tight">
          {plan.premisesName}
        </span>
      </div>
      <div className="border-r border-black flex items-center justify-center px-[3mm] text-center">
        <span className="text-[10.5pt] font-bold uppercase leading-[1.2]">
          {plan.address}
        </span>
      </div>
      <div className="flex flex-col items-center justify-center px-[2mm] text-center">
        <span className="text-[8.5pt] font-bold text-[#CC0000] leading-tight">
          Map Ref:
        </span>
        <span className="text-[14pt] font-bold text-black leading-tight uppercase">
          {plan.mapRef || "-"}
        </span>
      </div>
    </div>
  );
}

function Page1Header({ plan }: { plan: PrePlanDetail }) {
  const pegDisplay = plan.keyPegLabel || plan.linkedKey?.pegNumber || "N/A";
  const keyItems =
    plan.keyItemsSummary && plan.keyItemsSummary.length > 0
      ? plan.keyItemsSummary
      : plan.linkedKey?.itemTypes ?? [];
  const keyRows = [
    pegDisplay,
    keyItems[0] ?? "",
    keyItems[1] ?? "",
    keyItems[2] ?? "",
  ];
  const accessLabel = plan.accessCodeLabel ?? "DOOR CODES";

  return (
    <div>
      {/* Main Header Grid */}
      <div
        className="grid border-[1.5px] border-black text-black"
        style={{ gridTemplateColumns: "7.5% 44.5% 11% 27.5% 9.5%" }}
      >
        {/* Col 1: CFA Logo */}
        <div className="bg-white border-r border-black flex items-center justify-center p-[2mm]">
          <CfaLogo className="h-[19mm] w-[19mm]" />
        </div>

        {/* Col 2: Premises Name */}
        <div className="bg-[#D9D9D9] border-r border-black flex items-center justify-center px-[4mm] py-[2mm] text-center">
          <h1 className="text-[20pt] font-bold uppercase leading-[1.12] tracking-tight">
            {plan.premisesName}
          </h1>
        </div>

        {/* Col 3: KEYS + ALARM NO */}
        <div className="border-r border-black flex flex-col">
          <div className="bg-[#EE0000] text-white text-[8pt] font-bold text-center py-[0.6mm] border-b border-black leading-none">
            KEYS
          </div>
          <div className="grid flex-1 border-b border-black" style={{ gridTemplateColumns: "58% 42%" }}>
            <div className="bg-white border-r border-black flex flex-col justify-between">
              {keyRows.map((val, idx) => (
                <div
                  key={idx}
                  className={`px-[1.2mm] py-[0.3mm] text-[6.8pt] font-bold uppercase leading-[1.15] truncate min-h-[3.3mm] ${
                    idx < keyRows.length - 1 ? "border-b border-black" : ""
                  }`}
                >
                  {val}
                </div>
              ))}
            </div>
            <div className="bg-[#EE0000] text-white flex items-center justify-center text-[20pt] font-bold leading-none">
              {plan.hasKeys ? "Y" : "N"}
            </div>
          </div>
          <div className="bg-[#D9D9D9] text-center py-[0.8mm] px-[1mm]">
            <div className="text-[7.5pt] font-bold text-black leading-none">ALARM NO</div>
            <div className="text-[12pt] font-bold text-[#CC0000] leading-[1.15] uppercase truncate">
              {plan.alarmNumber || "N/A"}
            </div>
          </div>
        </div>

        {/* Col 4: Address + Door Codes / ASE */}
        <div className="bg-[#D9D9D9] border-r border-black flex flex-col justify-between">
          <div className="flex-1 flex items-center justify-center px-[2.5mm] py-[1.5mm] text-center border-b border-black">
            <span className="text-[10pt] font-bold uppercase leading-[1.18]">
              {plan.address}
            </span>
          </div>
          <div className="px-[2.5mm] py-[1.5mm] space-y-[1.2mm] text-[9pt] leading-[1.15]">
            <div className="flex items-baseline gap-[2mm]">
              <span className="font-bold text-[#CC0000] shrink-0">{accessLabel}:</span>
              <span className="font-bold text-black uppercase truncate">
                {plan.doorCodes || ""}
              </span>
            </div>
            <div className="flex items-baseline gap-[2mm]">
              <span className="font-bold text-[#CC0000] shrink-0">ASE No.</span>
              <span
                className={`font-bold uppercase truncate ${
                  plan.isAlarmedPremises && plan.aseNumber ? "text-black" : "text-[#CC0000]"
                }`}
              >
                {plan.isAlarmedPremises && plan.aseNumber
                  ? plan.aseNumber
                  : "NOT AN ALARMED PREMISES"}
              </span>
            </div>
          </div>
        </div>

        {/* Col 5: Map Ref */}
        <div className="bg-[#D9D9D9] flex flex-col items-center justify-center px-[2mm] py-[2mm] text-center">
          <div className="text-[9pt] font-bold text-[#CC0000] leading-tight">Map Ref:</div>
          <div className="text-[15.5pt] font-bold text-black leading-tight uppercase mt-[1mm]">
            {plan.mapRef || "-"}
          </div>
        </div>
      </div>

      {/* Sub-header Row: BRIGADE AREA + RESPONSE (spans 63% width matching template) */}
      <div
        className="grid mt-[1.5mm]"
        style={{ gridTemplateColumns: "19.5% 32.5% 11% 37%" }}
      >
        <div className="bg-[#D9D9D9] border-[1.5px] border-black flex items-center justify-center text-[10pt] font-bold uppercase py-[1.2mm] px-[2mm]">
          BRIGADE AREA
        </div>
        <div className="bg-white border-y-[1.5px] border-r-[1.5px] border-black flex items-center justify-center text-[10pt] font-bold text-[#CC0000] uppercase py-[1.2mm] px-[2mm] text-center">
          {plan.brigadeArea || "-"}
        </div>
        <div className="border-y-[1.5px] border-r-[1.5px] border-black flex flex-col text-center">
          <div className="bg-[#D9D9D9] border-b border-black text-[9.5pt] font-bold uppercase py-[0.7mm] leading-none">
            RESPONSE
          </div>
          <div className="bg-white text-[#CC0000] text-[10.5pt] font-bold uppercase py-[0.8mm] leading-none">
            {plan.responseCode || "-"}
          </div>
        </div>
        <div />
      </div>
    </div>
  );
}

function PhotoFrameGrid({
  photos,
  caption,
  maxHeightClass,
}: {
  photos: Array<{ storageId: string; caption?: string; url?: string | null }>;
  caption?: string;
  maxHeightClass: string;
}) {
  const visible = photos.slice(0, 2);
  return (
    <div className="flex flex-col items-center">
      {caption && (
        <p className="text-[9pt] font-bold text-black text-center mt-[1.5mm] mb-[1mm]">
          {caption}
        </p>
      )}
      {visible.length > 0 ? (
        <div
          className={`grid w-full gap-[3mm] mt-[1.5mm] ${
            visible.length === 2 ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          {visible.map((photo, idx) => (
            <div key={`${photo.storageId}-${idx}`} className="flex flex-col items-center">
              {photo.url ? (
                <img
                  src={photo.url}
                  alt={photo.caption || `Site photo ${idx + 1}`}
                  className={`w-full ${maxHeightClass} object-contain border border-neutral-300 bg-white`}
                />
              ) : (
                <div
                  className={`w-full ${maxHeightClass} border border-dashed border-neutral-400 flex items-center justify-center text-[8pt] text-neutral-500`}
                >
                  Photo loading
                </div>
              )}
              {photo.caption && (
                <p className="text-[8.5pt] font-bold text-black text-center mt-[1mm] leading-tight">
                  {photo.caption}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`w-full ${maxHeightClass} mt-[1.5mm] border border-dashed border-neutral-300 flex items-center justify-center text-[8pt] text-neutral-400`}
        >
          No photo uploaded
        </div>
      )}
    </div>
  );
}

function Page1Body({ plan }: { plan: PrePlanDetail }) {
  const applianceRows: Array<{ label: string; value: string }> = [
    { label: "PUMPER", value: plan.appliances.pumper },
    { label: "2ND PUMP", value: plan.appliances.secondPump },
    { label: "3RD PUMP", value: plan.appliances.thirdPump },
    ...(plan.appliances.extra ?? []).map((item) => ({
      label: item.label,
      value: item.location,
    })),
  ];

  const escalationRows = [
    { label: "Pumpers/Tankers", value: plan.escalation.pumpersTankers },
    { label: "Aerials", value: plan.escalation.aerials },
    { label: "MCV/FCV", value: plan.escalation.mcvFcv },
    { label: "Specialist Appliance", value: plan.escalation.specialistAppliance },
    { label: "Staging Area", value: plan.escalation.stagingArea },
    { label: "Road Closures/Traffic Management", value: plan.escalation.roadClosures },
  ];

  const specialItems = plan.specialInfo;
  const occupancyRows = [
    { label: "Staff", bh: plan.occupancy.staffBh, ah: plan.occupancy.staffAh },
    ...occupantTypes(plan.occupancy),
  ];

  return (
    <div
      className="grid gap-[8mm] mt-[2mm] flex-1 min-h-0"
      style={{ gridTemplateColumns: "53.5% 44.5%" }}
    >
      {/* Left Tactical Column */}
      <div className="flex flex-col gap-[2.5mm] min-h-0">
        {/* APPLIANCES */}
        <table className="w-full border-collapse border-[1.5px] border-black text-[8.5pt]">
          <thead>
            <tr className="bg-[#D9D9D9] border-b border-black">
              <th className="w-[38%] border-r border-black px-[2mm] py-[0.8mm] font-bold text-center uppercase">
                APPLIANCES
              </th>
              <th className="px-[2mm] py-[0.8mm] font-bold text-center uppercase">
                ON SCENE LOCATION
              </th>
            </tr>
          </thead>
          <tbody>
            {applianceRows.map((row, idx) => (
              <tr key={`${row.label}-${idx}`} className="border-b border-neutral-300 last:border-b-0">
                <td className="border-r border-black px-[2mm] py-[0.65mm] font-bold uppercase">
                  {row.label}
                </td>
                <td className="px-[2mm] py-[0.65mm] text-center uppercase font-medium">
                  {row.value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ESCALATION CONSIDERATIONS */}
        <table className="w-full border-collapse border-[1.5px] border-black text-[8.5pt]">
          <thead>
            <tr className="bg-[#D9D9D9] border-b border-black">
              <th className="w-[38%] border-r border-black px-[2mm] py-[0.8mm] font-bold text-center uppercase">
                ESCALATION CONSIDERATIONS
              </th>
              <th className="px-[2mm] py-[0.8mm] font-bold text-center uppercase">
                ON SCENE LOCATION
              </th>
            </tr>
          </thead>
          <tbody>
            {escalationRows.map((row) => (
              <tr key={row.label} className="border-b border-neutral-300 last:border-b-0">
                <td className="border-r border-black px-[2mm] py-[0.6mm] font-bold">
                  {row.label}
                </td>
                <td className="px-[2mm] py-[0.6mm] text-center uppercase font-medium">
                  {row.value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Blue-Sidebar Premises Info Matrix */}
        <div className="border-[1.5px] border-black flex flex-col flex-1 min-h-0 text-[8.2pt]">
          {/* TYPE OF BUSINESS */}
          <div className="grid border-b border-black" style={{ gridTemplateColumns: "23% 57% 20%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[1mm] text-center">
              TYPE OF BUSINESS
            </div>
            <div className="bg-[#FFFF99] border-r border-black flex items-center justify-center font-bold uppercase text-[9.5pt] px-[2mm] py-[1mm] text-center">
              {plan.businessType || "-"}
            </div>
            <div className="bg-[#8DB4E2] flex items-center justify-center text-black font-bold text-[9pt] px-[1.5mm] py-[1mm] text-center">
              Alarm Type
            </div>
          </div>

          {/* FIP LOCATION + Alarm Type Checkboxes */}
          <div className="grid border-b border-black" style={{ gridTemplateColumns: "23% 57% 20%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[2mm] text-center">
              FIP LOCATION
            </div>
            <div className="bg-white border-r border-black flex items-center justify-center font-bold uppercase text-[11pt] px-[3mm] py-[1.5mm] text-center leading-tight">
              {plan.fipLocation.trim() ||
                (plan.isAlarmedPremises ? "-" : "NOT AN ALARMED PREMISES")}
            </div>
            <div className="bg-[#FFFF99] px-[2mm] py-[1mm] flex flex-col justify-center gap-[0.6mm]">
              <AlarmCheckbox label="Smoke" checked={plan.alarmTypes.smoke} />
              <AlarmCheckbox label="Thermal" checked={plan.alarmTypes.thermal} />
              <AlarmCheckbox label="Sprinkler" checked={plan.alarmTypes.sprinkler} />
              <AlarmCheckbox label="VESDA" checked={plan.alarmTypes.vesda} />
              <AlarmCheckbox label="Gas Suppression" checked={plan.alarmTypes.gasSuppression} />
            </div>
          </div>

          {/* SERVICES */}
          <div className="grid border-b border-black" style={{ gridTemplateColumns: "23% 77%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[1.5mm] text-center">
              SERVICES
            </div>
            <div className="bg-white px-[2mm] py-[1mm] space-y-[0.4mm] leading-[1.2]">
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Main Switch Board:</span>
                <span className="uppercase">{plan.services.mainSwitchBoard}</span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Gas Isolation:</span>
                <span className="uppercase">{plan.services.gasIsolation}</span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Water Isolation Point:</span>
                <span className="uppercase">{plan.services.waterIsolation}</span>
              </div>
              {plan.services.solarPvIsolation && (
                <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                  <span className="font-bold">PV / Solar Isolation:</span>
                  <span className="uppercase">{plan.services.solarPvIsolation}</span>
                </div>
              )}
            </div>
          </div>

          {/* OCCUPANCY */}
          <div className="grid border-b border-black" style={{ gridTemplateColumns: "23% 77%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[1mm] text-center">
              OCCUPANCY
            </div>
            <div className="bg-white grid" style={{ gridTemplateColumns: "22% 28% 22% 28%" }}>
              {occupancyRows.map((row, idx) => {
                const rowBorder = idx < occupancyRows.length - 1 ? "border-b" : "";
                return (
                  <Fragment key={idx}>
                    <div className={`border-r ${rowBorder} border-black px-[1.5mm] py-[0.5mm] font-bold truncate`}>
                      {row.label} (BH)
                    </div>
                    <div className={`border-r ${rowBorder} border-black px-[1.5mm] py-[0.5mm]`}>{row.bh}</div>
                    <div className={`border-r ${rowBorder} border-black px-[1.5mm] py-[0.5mm] font-bold truncate`}>
                      {row.label} (AH)
                    </div>
                    <div className={`${rowBorder} border-black px-[1.5mm] py-[0.5mm]`}>{row.ah}</div>
                  </Fragment>
                );
              })}
            </div>
          </div>

          {/* SPECIAL INFO */}
          <div className="grid border-b border-black" style={{ gridTemplateColumns: "23% 77%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[2mm] text-center">
              SPECIAL INFO
            </div>
            <div className="bg-white px-[2.5mm] py-[1.2mm] flex flex-col justify-center items-center text-center min-h-[11mm] space-y-[0.5mm]">
              {specialItems.length === 0 ? (
                <span className="text-neutral-400">-</span>
              ) : (
                specialItems.map((item, idx) => (
                  <p
                    key={idx}
                    className={`leading-[1.2] ${
                      item.highlight ? "text-[#CC0000] font-semibold" : "text-black"
                    }`}
                  >
                    {item.text}
                  </p>
                ))
              )}
            </div>
          </div>

          {/* CONTACTS */}
          <div className="grid border-b border-black" style={{ gridTemplateColumns: "23% 77%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[1.5mm] text-center">
              CONTACTS
            </div>
            <div className="bg-white px-[2mm] py-[1mm] space-y-[0.5mm] leading-[1.2]">
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Business Hours:</span>
                <span className="font-bold whitespace-pre-line">
                  {formatContactLines(contactPeople(plan.contacts, "businessHours"))}
                </span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">After Hours:</span>
                <span className="font-bold whitespace-pre-line">
                  {formatContactLines(contactPeople(plan.contacts, "afterHours"))}
                </span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Security:</span>
                <span className="font-bold whitespace-pre-line">
                  {formatContactLines(contactPeople(plan.contacts, "security"))}
                </span>
              </div>
            </div>
          </div>

          {/* HAZARDS */}
          <div className="grid border-b border-black flex-1 min-h-[24mm]" style={{ gridTemplateColumns: "23% 77%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[2mm] text-center">
              HAZARDS
            </div>
            <div className="bg-white flex flex-col justify-between">
              <table className="w-full border-collapse text-[8pt]">
                <thead>
                  <tr className="bg-[#D9D9D9] border-b border-black">
                    <th className="w-[34%] border-r border-black px-[1.5mm] py-[0.5mm] text-left font-bold">
                      Product
                    </th>
                    <th className="w-[16%] border-r border-black px-[1.5mm] py-[0.5mm] text-left font-bold">
                      Quantity
                    </th>
                    <th className="w-[34%] border-r border-black px-[1.5mm] py-[0.5mm] text-left font-bold">
                      Location
                    </th>
                    <th className="w-[16%] px-[1.5mm] py-[0.5mm] text-left font-bold">
                      HB76 #
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {plan.hazards.map((h, idx) => (
                    <tr key={idx}>
                      <td className="px-[1.5mm] py-[0.4mm] font-semibold uppercase">{h.product}</td>
                      <td className="px-[1.5mm] py-[0.4mm]">{h.quantity}</td>
                      <td className="px-[1.5mm] py-[0.4mm] uppercase">{h.location}</td>
                      <td className="px-[1.5mm] py-[0.4mm] font-semibold">{h.hb76}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {plan.hazardsNote && (
                <div className="text-center font-bold text-[#CC0000] text-[8pt] px-[2mm] py-[0.8mm]">
                  {plan.hazardsNote}
                </div>
              )}
            </div>
          </div>

          {/* WATER SUPPLY */}
          <div className="grid" style={{ gridTemplateColumns: "23% 77%" }}>
            <div className="bg-[#8DB4E2] border-r border-black flex items-center justify-center text-white font-bold uppercase text-[9.5pt] px-[1.5mm] py-[1.5mm] text-center">
              WATER SUPPLY
            </div>
            <div className="bg-white px-[2mm] py-[1mm] space-y-[0.4mm] leading-[1.2]">
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Primary Main Location</span>
                <span>{plan.waterSupply.primaryMain}</span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Secondary Main Location</span>
                <span>{plan.waterSupply.secondaryMain}</span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Ring Main Location</span>
                <span>{plan.waterSupply.ringMain}</span>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "38% 62%" }}>
                <span className="font-bold">Other</span>
                <span>{plan.waterSupply.other}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Visual Column */}
      <div className="flex flex-col justify-between min-h-0">
        <div className="space-y-[4mm]">
          {plan.showFirePanelSection && (
            <div>
              <div className="bg-[#D9D9D9] border-[1.5px] border-black text-center text-[9pt] font-bold uppercase py-[0.8mm]">
                VIEW OF FIRE PANEL
              </div>
              <PhotoFrameGrid
                photos={plan.firePanelPhotos}
                caption={plan.firePanelCaption}
                maxHeightClass="h-[58mm]"
              />
            </div>
          )}

          <div>
            <div className="bg-[#D9D9D9] border-[1.5px] border-black text-center text-[9pt] font-bold uppercase py-[0.8mm]">
              STREET VIEW OF PREMISE
            </div>
            <PhotoFrameGrid
              photos={plan.streetViewPhotos}
              caption={plan.streetViewCaption}
              maxHeightClass={plan.showFirePanelSection ? "h-[60mm]" : "h-[118mm]"}
            />
          </div>
        </div>

        {/* Bottom-Right Review Stamp */}
        <div className="flex justify-end pt-[2mm]">
          <table className="w-[70%] border-collapse border-[1.5px] border-black text-[8.5pt]">
            <thead>
              <tr className="bg-[#D9D9D9] border-b border-black">
                <th className="w-[32%] border-r border-black px-[2mm] py-[0.8mm] font-normal text-left">
                  Date Checked
                </th>
                <th className="w-[38%] border-r border-black px-[2mm] py-[0.8mm] font-normal text-left">
                  Checked By:
                </th>
                <th className="w-[30%] px-[2mm] py-[0.8mm] font-normal text-left">
                  Review Date
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-white">
                <td className="border-r border-black px-[2mm] py-[1.4mm] text-center">
                  {formatPrePlanDate(plan.dateChecked) || "-"}
                </td>
                <td className="border-r border-black px-[2mm] py-[1.4mm] text-center uppercase">
                  {plan.checkedByName || "-"}
                </td>
                <td className="px-[2mm] py-[1.4mm] text-center">
                  {formatPrePlanDate(plan.reviewDate) || "-"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function MapPrintSheet({ plan }: { plan: PrePlanDetail }) {
  const map = plan.map;
  if (!map) return null;

  const usedLegend = collectUsedLegendItems(map.annotations);
  const annotatedNotes = map.annotations.filter((a) => a.notes && a.notes.trim().length > 0);

  return (
    <section className="preplan-sheet p-[6mm] flex flex-col gap-[3mm]">
      <RepeatingBanner plan={plan} />

      <div className="bg-[#D9D9D9] border-[1.5px] border-black px-[3mm] py-[1mm] flex items-center justify-between gap-[4mm]">
        <span className="text-[10pt] font-bold uppercase">
          {map.title || "SITE TACTICAL MAP"}
        </span>
        {map.routeNotes && (
          <span className="text-[8.5pt] font-semibold text-[#CC0000] truncate">
            {map.routeNotes}
          </span>
        )}
      </div>

      <div className="flex-1 min-h-0 border-[1.5px] border-black bg-white flex items-center justify-center overflow-hidden">
        {map.snapshotUrl ? (
          <img
            src={map.snapshotUrl}
            alt={`${plan.premisesName} tactical map`}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="text-center p-6 text-neutral-500 text-[10pt]">
            Map snapshot not captured yet. Open the Tactical Map tab and click &ldquo;Save Map &amp; Update Print Snapshot&rdquo;.
          </div>
        )}
      </div>

      {/* Tactical Legend + Marker Notes */}
      {(usedLegend.markers.length > 0 ||
        usedLegend.lines.length > 0 ||
        usedLegend.polygons.length > 0 ||
        annotatedNotes.length > 0) && (
        <div className="border-[1.5px] border-black bg-white px-[3mm] py-[2mm] space-y-[1.5mm]">
          <div className="flex flex-wrap items-center gap-x-[6mm] gap-y-[1.5mm] text-[8.5pt] font-bold uppercase">
            {usedLegend.markers.map((cat) => (
              <div key={cat} className="flex items-center gap-[1.5mm]">
                <TacticalMarkerSymbol category={cat} size={18} />
                <span>{TACTICAL_MARKER_META[cat].label}</span>
              </div>
            ))}
            {usedLegend.lines.map((style) => {
              const meta = TACTICAL_LINE_META[style];
              return (
                <div key={style} className="flex items-center gap-[1.5mm]">
                  <span
                    className="inline-block w-[7mm] h-[1mm]"
                    style={{
                      backgroundColor: meta.dasharray ? "transparent" : meta.color,
                      borderTop: meta.dasharray ? `2.5px dashed ${meta.color}` : undefined,
                    }}
                  />
                  <span>{meta.label}</span>
                </div>
              );
            })}
            {usedLegend.polygons.map((style) => {
              const meta = TACTICAL_POLYGON_META[style];
              return (
                <div key={style} className="flex items-center gap-[1.5mm]">
                  <span
                    className="inline-block w-[5mm] h-[3.5mm] border"
                    style={{
                      backgroundColor: meta.fillColor,
                      opacity: 0.55,
                      borderColor: meta.strokeColor,
                    }}
                  />
                  <span>{meta.label}</span>
                </div>
              );
            })}
          </div>

          {annotatedNotes.length > 0 && (
            <div className="border-t border-neutral-300 pt-[1mm] grid grid-cols-3 gap-x-[4mm] gap-y-[0.5mm] text-[7.8pt]">
              {annotatedNotes.slice(0, 9).map((a) => (
                <div key={a.id} className="truncate">
                  <span className="font-bold">{a.label}:</span> {a.notes}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ChemicalTable({ rows }: { rows: PrePlanPageData["chemicals"] }) {
  if (!rows || rows.length === 0) return null;
  const splitAt = rows.length > 8 ? Math.ceil(rows.length / 2) : rows.length;
  const chunks = rows.length > 8 ? [rows.slice(0, splitAt), rows.slice(splitAt)] : [rows];

  return (
    <div className={`grid gap-[5mm] ${chunks.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
      {chunks.map((chunk, tableIdx) => (
        <table
          key={tableIdx}
          className="w-full border-collapse border-[1.2px] border-black text-[8pt]"
        >
          <thead>
            <tr className="bg-[#D9D9D9] border-b border-black">
              <th className="border-r border-black px-[1.5mm] py-[0.8mm] font-bold text-center">
                Chemical
              </th>
              <th className="border-r border-black px-[1.5mm] py-[0.8mm] font-bold text-center">
                Location
              </th>
              <th className="border-r border-black px-[1.5mm] py-[0.8mm] font-bold text-center">
                Class
              </th>
              <th className="border-r border-black px-[1.5mm] py-[0.8mm] font-bold text-center">
                Package group
              </th>
              <th className="px-[1.5mm] py-[0.8mm] font-bold text-center">
                Max qty
              </th>
            </tr>
          </thead>
          <tbody>
            {chunk.map((row, rIdx) => (
              <tr key={rIdx} className="border-b border-black last:border-b-0">
                <td className="border-r border-black px-[1.5mm] py-[0.7mm] text-center font-medium">
                  {row.chemical}
                </td>
                <td className="border-r border-black px-[1.5mm] py-[0.7mm] text-center">
                  {row.location}
                </td>
                <td className="border-r border-black px-[1.5mm] py-[0.7mm] text-center">
                  {row.hazardClass}
                </td>
                <td className="border-r border-black px-[1.5mm] py-[0.7mm] text-center">
                  {row.packingGroup}
                </td>
                <td className="px-[1.5mm] py-[0.7mm] text-center">{row.maxQty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function SupplementaryPrintSheet({
  plan,
  page,
}: {
  plan: PrePlanDetail;
  page: PrePlanPageData;
}) {
  return (
    <section className="preplan-sheet p-[6mm] flex flex-col gap-[3mm]">
      <RepeatingBanner plan={plan} />

      {page.title && (
        <div className="bg-[#D9D9D9] border-[1.5px] border-black px-[3mm] py-[0.9mm] flex items-center justify-between">
          <span className="text-[10pt] font-bold uppercase">{page.title}</span>
          {page.notes && (
            <span className="text-[8.5pt] font-semibold text-black truncate ml-[4mm]">
              {page.notes}
            </span>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col gap-[3mm]">
        {page.layout === "chemical-manifest" && (
          <ChemicalTable rows={page.chemicals} />
        )}

        {page.layout === "single" && page.items[0] && (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center">
            {page.items[0].url && (
              <img
                src={page.items[0].url}
                alt={page.items[0].caption || page.title}
                className="max-w-full max-h-full object-contain"
              />
            )}
            {page.items[0].caption && (
              <p className="text-[9.5pt] font-bold text-black text-center mt-[1.5mm]">
                {page.items[0].caption}
              </p>
            )}
          </div>
        )}

        {page.layout === "two-column" && (
          <div className="flex-1 min-h-0 grid grid-cols-2 gap-[5mm]">
            {page.items.slice(0, 2).map((item) => (
              <div key={item.id} className="min-h-0 flex flex-col items-center justify-center">
                {item.url && (
                  <img
                    src={item.url}
                    alt={item.caption || page.title}
                    className="max-w-full flex-1 min-h-0 object-contain"
                  />
                )}
                {item.caption && (
                  <p className="text-[9.5pt] font-bold text-black text-center mt-[1.5mm]">
                    {item.caption}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {(page.layout === "grid-4" || page.layout === "grid-6") && (
          <div
            className={`flex-1 min-h-0 grid gap-[5mm] ${
              page.layout === "grid-6" ? "grid-cols-3 grid-rows-2" : "grid-cols-2 grid-rows-2"
            }`}
          >
            {page.items
              .slice(0, page.layout === "grid-6" ? 6 : 4)
              .map((item) => (
                <div key={item.id} className="min-h-0 flex flex-col items-center justify-between">
                  {item.url ? (
                    <img
                      src={item.url}
                      alt={item.caption || page.title}
                      className="w-full flex-1 min-h-0 object-contain border border-neutral-300 bg-white"
                    />
                  ) : (
                    <div className="w-full flex-1 border border-dashed border-neutral-300" />
                  )}
                  {item.caption && (
                    <p className="text-[9pt] font-bold text-black text-center mt-[1mm] leading-tight">
                      {item.caption}
                    </p>
                  )}
                </div>
              ))}
          </div>
        )}

        {page.layout === "chemical-manifest" && page.items.length > 0 && (
          <div className="flex-1 min-h-0 flex items-center justify-center border-[1.5px] border-[#CC0000] p-[2mm]">
            {page.items[0].url && (
              <img
                src={page.items[0].url}
                alt={page.items[0].caption || "Chemical plan"}
                className="max-w-full max-h-full object-contain"
              />
            )}
          </div>
        )}
      </div>

      {!page.title && page.notes && (
        <div className="text-[8.5pt] font-semibold text-black border-t border-black pt-[1mm]">
          {page.notes}
        </div>
      )}
    </section>
  );
}

export function PrePlanPrintSheet({
  plan,
  includeMapPage = true,
  includeSupplementaryPages = true,
}: PrePlanPrintSheetProps) {
  const showMap = Boolean(includeMapPage && plan.map?.enabled && plan.map?.includeInPrint);

  return (
    <div className="preplan-print-root">
      {/* Page 1: Tactical Summary Sheet */}
      <section className="preplan-sheet p-[6mm] flex flex-col">
        <Page1Header plan={plan} />
        <Page1Body plan={plan} />
      </section>

      {/* Page 2: Tactical Site Map Sheet */}
      {showMap && <MapPrintSheet plan={plan} />}

      {/* Pages 3+: Supplementary Floor Plans / Photo Grids / Chemical Manifests */}
      {includeSupplementaryPages &&
        plan.pages.map((page) => (
          <SupplementaryPrintSheet key={page._id} plan={plan} page={page} />
        ))}
    </div>
  );
}
