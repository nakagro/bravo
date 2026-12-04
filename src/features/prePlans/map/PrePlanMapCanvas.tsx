import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AttributionControl,
  GeoJSONSource,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  ScaleControl,
  type GeoJSONSourceSpecification,
  type MapMouseEvent,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useAction, useMutation } from "convex/react";
import {
  Camera,
  Check,
  Compass,
  Crosshair,
  Loader2,
  MapPin,
  MousePointer,
  PenLine,
  Pencil,
  Pentagon,
  RotateCcw,
  RotateCw,
  Search,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { SegmentedTabs } from "@/components/shared/SegmentedTabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toastError } from "@/lib/errors";
import {
  DEFAULT_STATION_COORDS,
  TACTICAL_LINE_META,
  TACTICAL_LINE_ORDER,
  TACTICAL_MARKER_META,
  TACTICAL_MARKER_ORDER,
  TACTICAL_POLYGON_META,
  TACTICAL_POLYGON_ORDER,
} from "../constants";
import { TacticalMarkerSymbol } from "../components/CfaLogo";
import {
  buildAnnotationsGeoJson,
  buildRasterMapStyle,
  collectUsedLegendItems,
  computeAnnotationBounds,
} from "./mapStyles";
import { captureMapSnapshot } from "./captureMapSnapshot";
import type {
  MapAnnotation,
  MapBaseLayer,
  MapCoord,
  MapLineStyle,
  MapMarkerCategory,
  MapPolygonStyle,
  PrePlanMapData,
} from "../types";

type EditorTool = "select" | "marker" | "line" | "polygon";

interface AddressSuggestion {
  shortAddress: string;
  label: string;
  suburb: string;
  latitude: number;
  longitude: number;
}

interface PrePlanMapCanvasProps {
  prePlanId: Id<"prePlans">;
  premisesName: string;
  address: string;
  initialMap: PrePlanMapData | null;
  canEdit?: boolean;
  mode: "view" | "edit";
  onModeChange?: (mode: "view" | "edit") => void;
  onSaved?: () => void;
}

const BASE_LAYER_SEGMENTS: Array<{ key: MapBaseLayer; label: string }> = [
  { key: "hybrid", label: "Hybrid" },
  { key: "satellite", label: "Satellite" },
  { key: "street", label: "Street" },
];

const SOURCE_POLYGONS = "preplan-polygons";
const SOURCE_LINES = "preplan-lines";
const SOURCE_DRAFT = "preplan-draft";

function createMarkerElement(
  annotation: Extract<MapAnnotation, { kind: "marker" }>,
  selected: boolean,
  interactive: boolean,
): HTMLElement {
  const meta = TACTICAL_MARKER_META[annotation.category];
  const wrapper = document.createElement("div");
  wrapper.style.display = "flex";
  wrapper.style.flexDirection = "column";
  wrapper.style.alignItems = "center";
  wrapper.style.cursor = interactive ? "grab" : "pointer";
  wrapper.style.userSelect = "none";

  const iconBox = document.createElement("div");
  iconBox.style.width = "28px";
  iconBox.style.height = "28px";
  iconBox.style.display = "flex";
  iconBox.style.alignItems = "center";
  iconBox.style.justifyContent = "center";
  iconBox.style.fontFamily = "Arial, Helvetica, sans-serif";
  iconBox.style.fontWeight = "900";
  iconBox.style.fontSize =
    meta.shortCode.length >= 3 ? "9px" : meta.shortCode.length === 2 ? "10px" : "12px";
  iconBox.style.color = meta.textColor;
  iconBox.style.backgroundColor = meta.fillColor;
  iconBox.style.border = `${meta.shape === "ring" ? "3px" : "2px"} solid ${meta.strokeColor}`;
  iconBox.style.boxShadow = selected
    ? "0 0 0 3px #111827, 0 2px 6px rgba(0,0,0,0.45)"
    : "0 2px 5px rgba(0,0,0,0.4)";

  if (meta.shape === "circle" || meta.shape === "ring") {
    iconBox.style.borderRadius = "9999px";
  } else if (meta.shape === "square") {
    iconBox.style.borderRadius = "4px";
  } else if (meta.shape === "pill") {
    iconBox.style.width = "34px";
    iconBox.style.height = "22px";
    iconBox.style.borderRadius = "9999px";
  } else if (meta.shape === "diamond") {
    iconBox.style.borderRadius = "3px";
    iconBox.style.transform = "rotate(45deg)";
    const inner = document.createElement("span");
    inner.style.transform = "rotate(-45deg)";
    inner.textContent = meta.shortCode;
    iconBox.appendChild(inner);
  } else if (meta.shape === "shield") {
    iconBox.style.borderRadius = "4px 4px 12px 12px";
  }

  if (meta.shape !== "diamond") {
    iconBox.textContent = meta.shortCode;
  }

  wrapper.appendChild(iconBox);

  const labelText = annotation.label.trim();
  if (labelText && labelText !== meta.shortCode) {
    const tag = document.createElement("span");
    tag.textContent = labelText;
    tag.style.marginTop = "2px";
    tag.style.padding = "1px 4px";
    tag.style.borderRadius = "3px";
    tag.style.backgroundColor = "rgba(255,255,255,0.92)";
    tag.style.color = "#111827";
    tag.style.fontSize = "10px";
    tag.style.fontWeight = "700";
    tag.style.lineHeight = "1.1";
    tag.style.whiteSpace = "nowrap";
    tag.style.boxShadow = "0 1px 2px rgba(0,0,0,0.25)";
    wrapper.appendChild(tag);
  }

  return wrapper;
}

export function PrePlanMapCanvas({
  prePlanId,
  premisesName,
  address,
  initialMap,
  canEdit = false,
  mode,
  onModeChange,
  onSaved,
}: PrePlanMapCanvasProps) {
  const searchAddress = useAction(api.prePlans.searchAddress);
  const generateUploadUrl = useMutation(api.prePlans.generateUploadUrl);
  const saveMapMutation = useMutation(api.prePlans.saveMap);

  const [enabled, setEnabled] = useState<boolean>(initialMap?.enabled ?? true);
  const [includeInPrint, setIncludeInPrint] = useState<boolean>(
    initialMap?.includeInPrint ?? true,
  );
  const [title, setTitle] = useState<string>(initialMap?.title ?? "SITE TACTICAL MAP");
  const [routeNotes, setRouteNotes] = useState<string>(initialMap?.routeNotes ?? "");
  const [baseLayer, setBaseLayer] = useState<MapBaseLayer>(initialMap?.baseLayer ?? "hybrid");
  const [annotations, setAnnotations] = useState<MapAnnotation[]>(initialMap?.annotations ?? []);
  const [viewport, setViewport] = useState({
    latitude: initialMap?.latitude ?? DEFAULT_STATION_COORDS.latitude,
    longitude: initialMap?.longitude ?? DEFAULT_STATION_COORDS.longitude,
    zoom: initialMap?.zoom ?? DEFAULT_STATION_COORDS.zoom,
    bearing: initialMap?.bearing ?? 0,
  });

  const [tool, setTool] = useState<EditorTool>("select");
  const [markerCategory, setMarkerCategory] = useState<MapMarkerCategory>("hydrant");
  const [lineStyle, setLineStyle] = useState<MapLineStyle>("truck_access");
  const [polygonStyle, setPolygonStyle] = useState<MapPolygonStyle>("hazard_zone");
  const [draftCoords, setDraftCoords] = useState<MapCoord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [addressQuery, setAddressQuery] = useState(address);
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [saving, setSaving] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<globalThis.Map<string, Marker>>(new globalThis.Map());
  const styleAppliedRef = useRef<MapBaseLayer | null>(null);

  // Refs so MapLibre event listeners always see latest state without re-creating the map
  const modeRef = useRef(mode);
  const toolRef = useRef(tool);
  const markerCatRef = useRef(markerCategory);
  const annotationsRef = useRef(annotations);
  const draftCoordsRef = useRef(draftCoords);
  modeRef.current = mode;
  toolRef.current = tool;
  markerCatRef.current = markerCategory;
  annotationsRef.current = annotations;
  draftCoordsRef.current = draftCoords;

  const selectedAnnotation = useMemo(
    () => annotations.find((a) => a.id === selectedId) ?? null,
    [annotations, selectedId],
  );
  const usedLegend = useMemo(() => collectUsedLegendItems(annotations), [annotations]);

  const syncGeoJsonLayers = useCallback(
    (map: MapLibreMap, nextAnnotations: MapAnnotation[], draftPts: MapCoord[], currentTool: EditorTool) => {
      if (!map.isStyleLoaded()) return;

      const geo = buildAnnotationsGeoJson(nextAnnotations);

      if (!map.getSource(SOURCE_POLYGONS)) {
        map.addSource(SOURCE_POLYGONS, { type: "geojson", data: geo.polygons });
        map.addLayer({
          id: "preplan-polygons-fill",
          type: "fill",
          source: SOURCE_POLYGONS,
          paint: {
            "fill-color": ["get", "fillColor"],
            "fill-opacity": ["get", "fillOpacity"],
          },
        });
        map.addLayer({
          id: "preplan-polygons-outline",
          type: "line",
          source: SOURCE_POLYGONS,
          paint: {
            "line-color": ["get", "strokeColor"],
            "line-width": 2.5,
          },
        });
      } else {
        (map.getSource(SOURCE_POLYGONS) as GeoJSONSource).setData(geo.polygons);
      }

      if (!map.getSource(SOURCE_LINES)) {
        map.addSource(SOURCE_LINES, { type: "geojson", data: geo.lines });
        map.addLayer({
          id: "preplan-lines-solid",
          type: "line",
          source: SOURCE_LINES,
          filter: ["==", ["get", "isDashed"], false],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": ["get", "color"],
            "line-width": ["get", "width"],
          },
        });
        map.addLayer({
          id: "preplan-lines-dashed",
          type: "line",
          source: SOURCE_LINES,
          filter: ["==", ["get", "isDashed"], true],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": ["get", "color"],
            "line-width": ["get", "width"],
            "line-dasharray": [2, 1.5],
          },
        });
      } else {
        (map.getSource(SOURCE_LINES) as GeoJSONSource).setData(geo.lines);
      }

      const draftFeatures: Array<
        | {
            type: "Feature";
            properties: Record<string, never>;
            geometry: {
              type: "Polygon";
              coordinates: number[][][];
            };
          }
        | {
            type: "Feature";
            properties: Record<string, never>;
            geometry: {
              type: "LineString";
              coordinates: number[][];
            };
          }
        | {
            type: "Feature";
            properties: Record<string, never>;
            geometry: {
              type: "Point";
              coordinates: number[];
            };
          }
      > = [];
      if (draftPts.length >= 2) {
        if (currentTool === "polygon" && draftPts.length >= 3) {
          draftFeatures.push({
            type: "Feature",
            properties: {},
            geometry: {
              type: "Polygon",
              coordinates: [[...draftPts.map((p) => [p.lng, p.lat]), [draftPts[0].lng, draftPts[0].lat]]],
            },
          });
        } else {
          draftFeatures.push({
            type: "Feature",
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: draftPts.map((p) => [p.lng, p.lat]),
            },
          });
        }
      }
      for (const pt of draftPts) {
        draftFeatures.push({
          type: "Feature",
          properties: {},
          geometry: { type: "Point", coordinates: [pt.lng, pt.lat] },
        });
      }

      const draftData: GeoJSONSourceSpecification["data"] = {
        type: "FeatureCollection",
        features: draftFeatures,
      };

      if (!map.getSource(SOURCE_DRAFT)) {
        map.addSource(SOURCE_DRAFT, { type: "geojson", data: draftData });
        map.addLayer({
          id: "preplan-draft-line",
          type: "line",
          source: SOURCE_DRAFT,
          paint: {
            "line-color": "#111827",
            "line-width": 2.5,
            "line-dasharray": [1.5, 1.5],
          },
        });
        map.addLayer({
          id: "preplan-draft-points",
          type: "circle",
          source: SOURCE_DRAFT,
          filter: ["==", ["geometry-type"], "Point"],
          paint: {
            "circle-radius": 5,
            "circle-color": "#FFFFFF",
            "circle-stroke-color": "#DC2626",
            "circle-stroke-width": 2,
          },
        });
      } else {
        (map.getSource(SOURCE_DRAFT) as GeoJSONSource).setData(draftData);
      }
    },
    [],
  );

  // Initialize MapLibre instance
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const markerStore = markersRef.current;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container,
        style: buildRasterMapStyle(baseLayer),
        center: [viewport.longitude, viewport.latitude],
        zoom: viewport.zoom,
        bearing: viewport.bearing,
        canvasContextAttributes: { preserveDrawingBuffer: true },
        attributionControl: false,
      });
      styleAppliedRef.current = baseLayer;
    } catch (err) {
      setMapError(err instanceof Error ? err.message : "Failed to initialize WebGL map");
      return;
    }

    map.addControl(new NavigationControl({ visualizePitch: false }), "top-left");
    map.addControl(new ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");

    const onStyleReady = () => {
      setMapReady(true);
      syncGeoJsonLayers(
        map,
        annotationsRef.current,
        draftCoordsRef.current,
        toolRef.current,
      );
    };

    map.on("load", onStyleReady);
    map.on("styledata", () => {
      if (map.isStyleLoaded()) {
        syncGeoJsonLayers(
          map,
          annotationsRef.current,
          draftCoordsRef.current,
          toolRef.current,
        );
      }
    });

    map.on("moveend", () => {
      const center = map.getCenter();
      setViewport({
        latitude: Number(center.lat.toFixed(6)),
        longitude: Number(center.lng.toFixed(6)),
        zoom: Number(map.getZoom().toFixed(2)),
        bearing: Math.round(map.getBearing()),
      });
    });

    map.on("click", (e: MapMouseEvent) => {
      const activeMode = modeRef.current;
      const activeTool = toolRef.current;

      if (activeMode !== "edit") {
        const hitFeatures = map.queryRenderedFeatures(e.point, {
          layers: [
            "preplan-lines-solid",
            "preplan-lines-dashed",
            "preplan-polygons-fill",
          ].filter((id) => Boolean(map.getLayer(id))),
        });
        if (hitFeatures.length > 0 && hitFeatures[0].properties?.id) {
          setSelectedId(String(hitFeatures[0].properties.id));
        }
        return;
      }

      if (activeTool === "select") {
        const hitFeatures = map.queryRenderedFeatures(e.point, {
          layers: [
            "preplan-lines-solid",
            "preplan-lines-dashed",
            "preplan-polygons-fill",
          ].filter((id) => Boolean(map.getLayer(id))),
        });
        if (hitFeatures.length > 0 && hitFeatures[0].properties?.id) {
          setSelectedId(String(hitFeatures[0].properties.id));
        } else {
          setSelectedId(null);
        }
        return;
      }

      if (activeTool === "marker") {
        const cat = markerCatRef.current;
        const meta = TACTICAL_MARKER_META[cat];
        const newMarker: MapAnnotation = {
          id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: "marker",
          category: cat,
          label: meta.shortCode,
          lng: Number(e.lngLat.lng.toFixed(6)),
          lat: Number(e.lngLat.lat.toFixed(6)),
        };
        setAnnotations((prev) => [...prev, newMarker]);
        setSelectedId(newMarker.id);
        setTool("select");
        return;
      }

      if (activeTool === "line" || activeTool === "polygon") {
        setDraftCoords((prev) => [
          ...prev,
          {
            lng: Number(e.lngLat.lng.toFixed(6)),
            lat: Number(e.lngLat.lat.toFixed(6)),
          },
        ]);
      }
    });

    mapRef.current = map;

    return () => {
      for (const m of markerStore.values()) m.remove();
      markerStore.clear();
      map.remove();
      mapRef.current = null;
    };
    // Intentionally initialize MapLibre once on mount; style/data sync happens in separate effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap style cleanly when baseLayer changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleAppliedRef.current === baseLayer) return;
    styleAppliedRef.current = baseLayer;
    map.setStyle(buildRasterMapStyle(baseLayer));
  }, [baseLayer]);

  // Sync GeoJSON lines/polygons/draft
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    syncGeoJsonLayers(map, annotations, draftCoords, tool);
  }, [annotations, draftCoords, mapReady, syncGeoJsonLayers, tool]);

  // Sync HTML markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const m of markersRef.current.values()) m.remove();
    markersRef.current.clear();

    for (const annotation of annotations) {
      if (annotation.kind !== "marker") continue;
      const el = createMarkerElement(
        annotation,
        annotation.id === selectedId,
        mode === "edit",
      );
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setSelectedId(annotation.id);
      });

      const marker = new Marker({
        element: el,
        anchor: "center",
        draggable: mode === "edit",
      })
        .setLngLat([annotation.lng, annotation.lat])
        .addTo(map);

      if (mode === "edit") {
        marker.on("dragend", () => {
          const nextLngLat = marker.getLngLat();
          setAnnotations((prev) =>
            prev.map((item) =>
              item.id === annotation.id && item.kind === "marker"
                ? {
                    ...item,
                    lng: Number(nextLngLat.lng.toFixed(6)),
                    lat: Number(nextLngLat.lat.toFixed(6)),
                  }
                : item,
            ),
          );
          setSelectedId(annotation.id);
        });
      }

      markersRef.current.set(annotation.id, marker);
    }
  }, [annotations, mode, selectedId]);

  const finishDraftShape = () => {
    if (tool === "line") {
      if (draftCoords.length < 2) {
        toast.error("Click at least 2 points on the map to finish a line");
        return;
      }
      const meta = TACTICAL_LINE_META[lineStyle];
      const item: MapAnnotation = {
        id: `l-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "line",
        style: lineStyle,
        label: meta.label,
        coordinates: draftCoords,
      };
      setAnnotations((prev) => [...prev, item]);
      setSelectedId(item.id);
    } else if (tool === "polygon") {
      if (draftCoords.length < 3) {
        toast.error("Click at least 3 corners on the map to finish a zone");
        return;
      }
      const meta = TACTICAL_POLYGON_META[polygonStyle];
      const item: MapAnnotation = {
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "polygon",
        style: polygonStyle,
        label: meta.label,
        coordinates: draftCoords,
      };
      setAnnotations((prev) => [...prev, item]);
      setSelectedId(item.id);
    }
    setDraftCoords([]);
    setTool("select");
  };

  const handleAddressSearch = async () => {
    if (addressQuery.trim().length < 3) {
      toast.error("Enter at least 3 characters to search an address");
      return;
    }
    setSearchingAddress(true);
    try {
      const results = await searchAddress({ query: addressQuery });
      setSuggestions(results);
      if (results.length === 0) {
        toast.info("No matching Australian addresses found");
      }
    } catch (err) {
      toastError(err, "Address search failed");
    } finally {
      setSearchingAddress(false);
    }
  };

  const flyToSuggestion = (s: AddressSuggestion) => {
    setSuggestions([]);
    setAddressQuery(s.shortAddress);
    mapRef.current?.flyTo({
      center: [s.longitude, s.latitude],
      zoom: 17.5,
      bearing: 0,
    });
  };

  const handleFitAnnotations = () => {
    const bounds = computeAnnotationBounds(annotations);
    if (!bounds || !mapRef.current) return;
    mapRef.current.fitBounds(bounds, { padding: 60, maxZoom: 18 });
  };

  const rotateBy = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    const next = Math.round(map.getBearing() + delta);
    map.easeTo({ bearing: next, duration: 200 });
  };

  const handleSaveMap = async () => {
    setSaving(true);
    try {
      let snapshotStorageId: Id<"_storage"> | undefined;
      const map = mapRef.current;
      if (map && enabled) {
        try {
          const snap = await captureMapSnapshot(map, annotations, viewport.bearing);
          const uploadUrl = await generateUploadUrl();
          const uploadRes = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": "image/png" },
            body: snap.blob,
          });
          if (uploadRes.ok) {
            const payload = (await uploadRes.json()) as { storageId: Id<"_storage"> };
            snapshotStorageId = payload.storageId;
          } else {
            toast.warning("Saved map annotations, but image snapshot upload failed");
          }
        } catch {
          toast.warning("Saved map annotations; printable snapshot could not be captured on this browser");
        }
      }

      await saveMapMutation({
        prePlanId,
        enabled,
        includeInPrint,
        title: title.trim() || undefined,
        latitude: viewport.latitude,
        longitude: viewport.longitude,
        zoom: viewport.zoom,
        bearing: viewport.bearing,
        baseLayer,
        routeNotes: routeNotes.trim() || undefined,
        annotations,
        ...(snapshotStorageId ? { snapshotStorageId } : {}),
      });

      toast.success("Tactical map and A3 print snapshot saved");
      onSaved?.();
    } catch (err) {
      toastError(err, "Failed to save tactical map");
    } finally {
      setSaving(false);
    }
  };

  if (mapError) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-center space-y-2">
        <p className="font-medium text-destructive">Unable to initialize interactive map</p>
        <p className="text-sm text-muted-foreground">{mapError}</p>
        {initialMap?.snapshotUrl && (
          <img
            src={initialMap.snapshotUrl}
            alt={`${premisesName} map snapshot`}
            className="mx-auto max-h-96 rounded border mt-4 object-contain"
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Bar: Basemap Segmented Control, Fit, Bearing & Edit Mode */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedTabs
          segments={BASE_LAYER_SEGMENTS}
          value={baseLayer}
          onChange={setBaseLayer}
          ariaLabel="Map base layer"
          className="w-full sm:w-auto sm:min-w-[240px]"
        />

        {(annotations.length > 0 || mode === "edit" || (canEdit && onModeChange)) && (
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
            {annotations.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-10 sm:min-h-9 px-2.5 text-xs gap-1"
                onClick={handleFitAnnotations}
              >
                <Crosshair className="h-3.5 w-3.5" />
                Fit Pins
              </Button>
            )}

            {mode === "edit" && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-10 sm:min-h-9 px-2 text-xs"
                  onClick={() => rotateBy(-15)}
                  title="Rotate 15 degrees counter-clockwise"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-10 sm:min-h-9 px-2 text-xs gap-1"
                  onClick={() => mapRef.current?.easeTo({ bearing: 0, duration: 200 })}
                  title="Reset North up"
                >
                  <Compass className="h-3.5 w-3.5" />
                  {viewport.bearing}°
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-10 sm:min-h-9 px-2 text-xs"
                  onClick={() => rotateBy(15)}
                  title="Rotate 15 degrees clockwise"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </Button>
                <Badge variant="outline" className="text-[11px] font-mono">
                  z{viewport.zoom.toFixed(1)}
                </Badge>
              </>
            )}

            {canEdit && onModeChange && (
              <Button
                type="button"
                size="sm"
                variant={mode === "edit" ? "secondary" : "outline"}
                className="min-h-10 sm:min-h-9 px-3 text-xs gap-1.5"
                onClick={() => onModeChange(mode === "edit" ? "view" : "edit")}
              >
                {mode === "edit" ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Done
                  </>
                ) : (
                  <>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Map
                  </>
                )}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Edit Mode Toolbar: Address Search + Drawing Tools */}
      {mode === "edit" && (
        <div className="space-y-3 rounded-lg border bg-card p-3">
          {/* Address Geocoder */}
          <div className="relative flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Input
                value={addressQuery}
                onChange={(e) => setAddressQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddressSearch();
                  }
                }}
                placeholder="Search premises address to center map..."
                className="h-9 text-sm pr-8"
              />
              {addressQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setAddressQuery("");
                    setSuggestions([]);
                  }}
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {suggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-10 z-20 rounded-md border bg-popover shadow-lg divide-y">
                  {suggestions.map((s, idx) => (
                    <button
                      key={`${s.latitude}-${s.longitude}-${idx}`}
                      type="button"
                      onClick={() => flyToSuggestion(s)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-accent hover:text-accent-foreground transition-colors"
                    >
                      <div className="font-medium">{s.shortAddress}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{s.label}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-9 gap-1.5"
              onClick={() => void handleAddressSearch()}
              disabled={searchingAddress}
            >
              {searchingAddress ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Locate Address
            </Button>
          </div>

          {/* Drawing Tools */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={tool === "select" ? "default" : "outline"}
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                setDraftCoords([]);
                setTool("select");
              }}
            >
              <MousePointer className="h-3.5 w-3.5" />
              Select / Drag
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool === "marker" ? "default" : "outline"}
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                setDraftCoords([]);
                setTool("marker");
              }}
            >
              <MapPin className="h-3.5 w-3.5" />
              Place Symbol
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool === "line" ? "default" : "outline"}
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                setDraftCoords([]);
                setTool("line");
              }}
            >
              <PenLine className="h-3.5 w-3.5" />
              Draw Route / Line
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tool === "polygon" ? "default" : "outline"}
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                setDraftCoords([]);
                setTool("polygon");
              }}
            >
              <Pentagon className="h-3.5 w-3.5" />
              Draw Zone / Area
            </Button>
          </div>

          {/* Sub-palette for active drawing tool */}
          {tool === "marker" && (
            <div className="rounded-md bg-muted/40 p-2.5 space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Pick a symbol, then click on the map to place it:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5">
                {TACTICAL_MARKER_ORDER.map((cat) => {
                  const meta = TACTICAL_MARKER_META[cat];
                  const active = markerCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMarkerCategory(cat)}
                      className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-left text-[11px] transition-colors ${
                        active
                          ? "border-primary bg-primary/10 font-semibold"
                          : "border-border bg-background hover:bg-muted"
                      }`}
                    >
                      <TacticalMarkerSymbol category={cat} size={18} />
                      <span className="truncate">{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(tool === "line" || tool === "polygon") && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {tool === "line" ? (
                  <Select
                    value={lineStyle}
                    onValueChange={(v) => setLineStyle(v as MapLineStyle)}
                  >
                    <SelectTrigger className="h-8 w-52 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TACTICAL_LINE_ORDER.map((style) => (
                        <SelectItem key={style} value={style} className="text-xs">
                          {TACTICAL_LINE_META[style].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select
                    value={polygonStyle}
                    onValueChange={(v) => setPolygonStyle(v as MapPolygonStyle)}
                  >
                    <SelectTrigger className="h-8 w-56 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TACTICAL_POLYGON_ORDER.map((style) => (
                        <SelectItem key={style} value={style} className="text-xs">
                          {TACTICAL_POLYGON_META[style].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <span className="text-xs text-muted-foreground">
                  Click points on the map ({draftCoords.length} placed)
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  disabled={draftCoords.length === 0}
                  onClick={() => setDraftCoords((prev) => prev.slice(0, -1))}
                >
                  <Undo2 className="h-3 w-3" />
                  Undo Point
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  onClick={() => {
                    setDraftCoords([]);
                    setTool("select");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={finishDraftShape}
                >
                  <Check className="h-3 w-3" />
                  Finish {tool === "line" ? "Route" : "Zone"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Map Viewport */}
      <div className="relative overflow-hidden rounded-lg border border-border shadow-sm">
        <div
          ref={containerRef}
          className={`w-full ${mode === "edit" ? "h-[460px] sm:h-[540px]" : "h-[400px] sm:h-[500px]"}`}
        />
      </div>

      {/* Selected Annotation Inspector (View or Edit) */}
      {selectedAnnotation && (
        <div className="rounded-lg border bg-card p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {selectedAnnotation.kind === "marker" && (
                <TacticalMarkerSymbol category={selectedAnnotation.category} size={22} />
              )}
              <span className="text-sm font-semibold">
                {selectedAnnotation.kind === "marker"
                  ? TACTICAL_MARKER_META[selectedAnnotation.category].label
                  : selectedAnnotation.kind === "line"
                    ? TACTICAL_LINE_META[selectedAnnotation.style].label
                    : TACTICAL_POLYGON_META[selectedAnnotation.style].label}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {mode === "edit" && (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    setAnnotations((prev) => prev.filter((a) => a.id !== selectedAnnotation.id));
                    setSelectedId(null);
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => setSelectedId(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {mode === "edit" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">On-Map Label</Label>
                <Input
                  value={selectedAnnotation.label}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAnnotations((prev) =>
                      prev.map((a) => (a.id === selectedAnnotation.id ? { ...a, label: val } : a)),
                    );
                  }}
                  className="h-8 text-xs"
                  placeholder="Short label shown on map & snapshot"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Operational Notes</Label>
                <Input
                  value={selectedAnnotation.notes ?? ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAnnotations((prev) =>
                      prev.map((a) =>
                        a.id === selectedAnnotation.id
                          ? { ...a, notes: val || undefined }
                          : a,
                      ),
                    );
                  }}
                  className="h-8 text-xs"
                  placeholder="e.g. Max pressure 1000kPa, locked gate"
                />
              </div>
            </div>
          ) : (
            <div className="text-xs space-y-1">
              <p className="font-medium">{selectedAnnotation.label}</p>
              {selectedAnnotation.notes && (
                <p className="text-muted-foreground">{selectedAnnotation.notes}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Used Tactical Legend Strip */}
      {(usedLegend.markers.length > 0 ||
        usedLegend.lines.length > 0 ||
        usedLegend.polygons.length > 0) && (
        <div className="rounded-lg border bg-card p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            Tactical Map Legend ({annotations.length} annotations)
          </p>
          <div className="flex flex-wrap gap-3">
            {usedLegend.markers.map((cat) => (
              <div key={cat} className="flex items-center gap-1.5 text-xs">
                <TacticalMarkerSymbol category={cat} size={18} />
                <span>{TACTICAL_MARKER_META[cat].label}</span>
              </div>
            ))}
            {usedLegend.lines.map((style) => {
              const meta = TACTICAL_LINE_META[style];
              return (
                <div key={style} className="flex items-center gap-1.5 text-xs">
                  <span
                    className="inline-block w-6 h-1 rounded"
                    style={{
                      backgroundColor: meta.dasharray ? "transparent" : meta.color,
                      borderTop: meta.dasharray ? `3px dashed ${meta.color}` : undefined,
                    }}
                  />
                  <span>{meta.label}</span>
                </div>
              );
            })}
            {usedLegend.polygons.map((style) => {
              const meta = TACTICAL_POLYGON_META[style];
              return (
                <div key={style} className="flex items-center gap-1.5 text-xs">
                  <span
                    className="inline-block w-4 h-3.5 rounded-xs border"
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
        </div>
      )}

      {/* Edit Mode: Print Integration & Save Footer */}
      {mode === "edit" && (
        <div className="rounded-lg border bg-card p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="map-title" className="text-xs font-medium">
                Print Sheet Map Title
              </Label>
              <Input
                id="map-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="SITE TACTICAL MAP"
                className="h-9 text-sm"
              />
            </div>
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="map-enabled" className="text-xs font-medium">
                  Enable Interactive Map for this Pre-Plan
                </Label>
                <Switch
                  id="map-enabled"
                  checked={enabled}
                  onCheckedChange={setEnabled}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="map-print" className="text-xs font-medium">
                  Include Map as Page 2 on A3 Printout & PDF
                </Label>
                <Switch
                  id="map-print"
                  checked={includeInPrint}
                  onCheckedChange={setIncludeInPrint}
                  disabled={!enabled}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="map-route-notes" className="text-xs font-medium">
              Station Response / Approach Route Notes
            </Label>
            <Textarea
              id="map-route-notes"
              value={routeNotes}
              onChange={(e) => setRouteNotes(e.target.value)}
              rows={2}
              placeholder="e.g. 4 min (2.5 km) via Main Rd -> turn left into North Gate"
              className="text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
            <p className="text-xs text-muted-foreground">
              Saving captures a high-resolution PNG snapshot of this exact viewport and overlays for A3 printing.
            </p>
            <Button
              type="button"
              onClick={() => void handleSaveMap()}
              disabled={saving}
              className="gap-1.5"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
              {saving ? "Capturing & Saving..." : "Save Map & Update Print Snapshot"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
