import { describe, expect, it } from "vitest";
import {
  buildAnnotationsGeoJson,
  buildRasterMapStyle,
  collectUsedLegendItems,
  computeAnnotationBounds,
} from "./mapStyles";
import type { MapAnnotation } from "../types";

describe("prePlans mapStyles helpers", () => {
  it("builds valid raster map styles for satellite, hybrid, and street", () => {
    const sat = buildRasterMapStyle("satellite");
    expect(sat.layers.map((l) => l.id)).toEqual(["esri-imagery"]);

    const hybrid = buildRasterMapStyle("hybrid");
    expect(hybrid.layers.map((l) => l.id)).toEqual([
      "esri-imagery",
      "esri-roads",
      "esri-places",
    ]);

    const street = buildRasterMapStyle("street");
    expect(street.layers.map((l) => l.id)).toEqual(["carto-street"]);
  });

  it("converts annotations to GeoJSON, closes polygons, and deduplicates legend entries", () => {
    const annotations: MapAnnotation[] = [
      {
        id: "m1",
        kind: "marker",
        category: "hydrant",
        label: "H1",
        lng: 144.61,
        lat: -37.87,
      },
      {
        id: "m2",
        kind: "marker",
        category: "hydrant",
        label: "H2",
        lng: 144.611,
        lat: -37.871,
      },
      {
        id: "m3",
        kind: "marker",
        category: "fip",
        label: "FIP",
        lng: 144.612,
        lat: -37.872,
      },
      {
        id: "l1",
        kind: "line",
        style: "truck_access",
        label: "Truck Entry",
        coordinates: [
          { lng: 144.609, lat: -37.87 },
          { lng: 144.61, lat: -37.87 },
        ],
      },
      {
        id: "p1",
        kind: "polygon",
        style: "hazard_zone",
        label: "Chem Store",
        coordinates: [
          { lng: 144.61, lat: -37.87 },
          { lng: 144.611, lat: -37.87 },
          { lng: 144.611, lat: -37.871 },
        ],
      },
    ];

    const geo = buildAnnotationsGeoJson(annotations);
    expect(geo.lines.features).toHaveLength(1);
    expect(geo.polygons.features).toHaveLength(1);
    const polyCoords = geo.polygons.features[0].geometry.coordinates[0];
    expect(polyCoords).toHaveLength(4);
    expect(polyCoords[0]).toEqual(polyCoords[3]);

    const legend = collectUsedLegendItems(annotations);
    expect(legend.markers).toEqual(["hydrant", "fip"]);
    expect(legend.lines).toEqual(["truck_access"]);
    expect(legend.polygons).toEqual(["hazard_zone"]);

    const bounds = computeAnnotationBounds(annotations);
    expect(bounds).toEqual([
      [144.609, -37.872],
      [144.612, -37.87],
    ]);
  });
});
