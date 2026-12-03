import type { StyleSpecification } from "maplibre-gl";
import {
  TACTICAL_LINE_META,
  TACTICAL_MARKER_META,
  TACTICAL_POLYGON_META,
} from "../constants";
import type {
  MapAnnotation,
  MapBaseLayer,
  MapLineStyle,
  MapMarkerCategory,
  MapPolygonStyle,
} from "../types";

export function buildRasterMapStyle(layer: MapBaseLayer): StyleSpecification {
  if (layer === "street") {
    return {
      version: 8,
      sources: {
        carto: {
          type: "raster",
          tiles: ["https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png"],
          tileSize: 256,
          maxzoom: 19,
          attribution: "&copy; OpenStreetMap contributors &copy; CARTO",
        },
      },
      layers: [
        {
          id: "carto-street",
          type: "raster",
          source: "carto",
        },
      ],
    };
  }

  if (layer === "satellite") {
    return {
      version: 8,
      sources: {
        esriImagery: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          maxzoom: 19,
          attribution: "Tiles &copy; Esri",
        },
      },
      layers: [
        {
          id: "esri-imagery",
          type: "raster",
          source: "esriImagery",
        },
      ],
    };
  }

  return {
    version: 8,
    sources: {
      esriImagery: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Tiles &copy; Esri",
      },
      esriRoads: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 19,
      },
      esriPlaces: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 19,
      },
    },
    layers: [
      {
        id: "esri-imagery",
        type: "raster",
        source: "esriImagery",
      },
      {
        id: "esri-roads",
        type: "raster",
        source: "esriRoads",
      },
      {
        id: "esri-places",
        type: "raster",
        source: "esriPlaces",
      },
    ],
  };
}

export function buildAnnotationsGeoJson(annotations: MapAnnotation[]) {
  const lineFeatures = annotations
    .filter((a): a is Extract<MapAnnotation, { kind: "line" }> => a.kind === "line")
    .filter((a) => a.coordinates.length >= 2)
    .map((line) => {
      const meta = TACTICAL_LINE_META[line.style];
      return {
        type: "Feature" as const,
        properties: {
          id: line.id,
          label: line.label,
          style: line.style,
          color: meta.color,
          width: meta.width,
          isDashed: Boolean(meta.dasharray),
        },
        geometry: {
          type: "LineString" as const,
          coordinates: line.coordinates.map((pt) => [pt.lng, pt.lat]),
        },
      };
    });

  const polygonFeatures = annotations
    .filter((a): a is Extract<MapAnnotation, { kind: "polygon" }> => a.kind === "polygon")
    .filter((a) => a.coordinates.length >= 3)
    .map((poly) => {
      const meta = TACTICAL_POLYGON_META[poly.style];
      const ring = poly.coordinates.map((pt) => [pt.lng, pt.lat]);
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([...first]);
      }
      return {
        type: "Feature" as const,
        properties: {
          id: poly.id,
          label: poly.label,
          style: poly.style,
          fillColor: meta.fillColor,
          fillOpacity: meta.fillOpacity,
          strokeColor: meta.strokeColor,
        },
        geometry: {
          type: "Polygon" as const,
          coordinates: [ring],
        },
      };
    });

  return {
    lines: {
      type: "FeatureCollection" as const,
      features: lineFeatures,
    },
    polygons: {
      type: "FeatureCollection" as const,
      features: polygonFeatures,
    },
  };
}

export interface UsedLegendItems {
  markers: MapMarkerCategory[];
  lines: MapLineStyle[];
  polygons: MapPolygonStyle[];
}

export function collectUsedLegendItems(annotations: MapAnnotation[]): UsedLegendItems {
  const markers: MapMarkerCategory[] = [];
  const lines: MapLineStyle[] = [];
  const polygons: MapPolygonStyle[] = [];

  for (const annotation of annotations) {
    if (annotation.kind === "marker") {
      if (!markers.includes(annotation.category) && TACTICAL_MARKER_META[annotation.category]) {
        markers.push(annotation.category);
      }
    } else if (annotation.kind === "line") {
      if (!lines.includes(annotation.style) && TACTICAL_LINE_META[annotation.style]) {
        lines.push(annotation.style);
      }
    } else if (annotation.kind === "polygon") {
      if (!polygons.includes(annotation.style) && TACTICAL_POLYGON_META[annotation.style]) {
        polygons.push(annotation.style);
      }
    }
  }

  return { markers, lines, polygons };
}

export function computeAnnotationBounds(
  annotations: MapAnnotation[],
): [[number, number], [number, number]] | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (lng: number, lat: number) => {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  };

  for (const a of annotations) {
    if (a.kind === "marker") {
      visit(a.lng, a.lat);
    } else {
      for (const pt of a.coordinates) visit(pt.lng, pt.lat);
    }
  }

  if (!Number.isFinite(minLng)) return null;
  if (minLng === maxLng && minLat === maxLat) {
    return [
      [minLng - 0.001, minLat - 0.001],
      [maxLng + 0.001, maxLat + 0.001],
    ];
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}
