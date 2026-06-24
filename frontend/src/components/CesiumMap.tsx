import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface CesiumMapPoint {
  id?: string | number;
  name?: string;
  longitude?: number;
  latitude?: number;
  lng?: number;
  lat?: number;
  lon?: number;
  altitude?: number;
  height?: number;
  status?: string;
  type?: string;
  color?: string;
  raw?: unknown;
}

export interface CesiumMapClick {
  longitude: number;
  latitude: number;
  height?: number;
}

interface CesiumMapProps {
  className?: string;
  points?: CesiumMapPoint[];
  routePoints?: CesiumMapPoint[];
  groups?: unknown[];
  flightAreas?: unknown[];
  focus?: CesiumMapPoint;
  highResolution?: boolean;
  recenterKey?: string | number | null;
  onMapClick?: (point: CesiumMapClick) => void;
  onEntityClick?: (payload: unknown) => void;
}

let cesiumLoadPromise: Promise<void> | null = null;

function loadStyle(href: string) {
  const existing = document.querySelector(`link[href="${href}"]`);
  if (existing) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

function loadScript(src: string) {
  if (window.Cesium) return Promise.resolve();
  if (cesiumLoadPromise) return cesiumLoadPromise;
  cesiumLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("failed to load Cesium")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("failed to load Cesium"));
    document.body.appendChild(script);
  });
  return cesiumLoadPromise;
}

function getCesiumBaseUrl() {
  const base = import.meta.env.BASE_URL || "/";
  const normalized = base.endsWith("/") ? base : `${base}/`;
  return `${normalized}cesium/`;
}

function toNumber(value: unknown) {
  const num = Number(value);
  return Number.isFinite(num) ? num : undefined;
}

function normalizePoint(point: CesiumMapPoint | any): (CesiumMapPoint & { longitude: number; latitude: number }) | null {
  const longitude = toNumber(point?.longitude ?? point?.lng ?? point?.lon ?? point?.x);
  const latitude = toNumber(point?.latitude ?? point?.lat ?? point?.y);
  if (longitude === undefined || latitude === undefined) return null;
  return { ...point, longitude, latitude };
}

function parseMaybeJson(value: unknown): any {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value;
}

function readCoordinates(value: any): number[][] {
  const source = parseMaybeJson(value);
  const coordinates =
    source?.coordinates ??
    source?.geometry?.coordinates ??
    source?.content?.geometry?.coordinates ??
    source?.resource?.content?.geometry?.coordinates ??
    source?.points ??
    source?.path ??
    [];
  if (!Array.isArray(coordinates)) return [];
  const flatten = (items: any[]): any[] => {
    if (!items.length) return [];
    if (typeof items[0]?.[0] === "number") return items;
    return flatten(items[0] || []);
  };
  return flatten(coordinates)
    .map((item) => [Number(item[0]), Number(item[1]), Number(item[2] ?? 0)])
    .filter((item) => Number.isFinite(item[0]) && Number.isFinite(item[1]));
}

function cssColor(Cesium: any, value: string | undefined, fallback: any) {
  if (!value) return fallback;
  try {
    return Cesium.Color.fromCssColorString(value);
  } catch {
    return fallback;
  }
}

export default function CesiumMap({
  className,
  points = [],
  routePoints = [],
  groups = [],
  flightAreas = [],
  focus,
  highResolution = false,
  recenterKey,
  onMapClick,
  onEntityClick,
}: CesiumMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<any>(null);
  const handlerRef = useRef<any>(null);
  const cameraReadyRef = useRef(false);
  const onMapClickRef = useRef(onMapClick);
  const onEntityClickRef = useRef(onEntityClick);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  const cesiumBaseUrl = useMemo(getCesiumBaseUrl, []);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
    onEntityClickRef.current = onEntityClick;
  }, [onMapClick, onEntityClick]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      if (!containerRef.current || viewerRef.current) return;
      window.CESIUM_BASE_URL = cesiumBaseUrl;
      loadStyle(`${cesiumBaseUrl}Widgets/widgets.css`);
      await loadScript(`${cesiumBaseUrl}Cesium.js`);
      if (cancelled || !containerRef.current) return;

      const Cesium = window.Cesium;
      const viewer = new Cesium.Viewer(containerRef.current, {
        animation: false,
        baseLayerPicker: false,
        fullscreenButton: false,
        geocoder: false,
        homeButton: false,
        infoBox: false,
        navigationHelpButton: false,
        sceneModePicker: false,
        selectionIndicator: false,
        timeline: false,
        terrainProvider: new Cesium.EllipsoidTerrainProvider(),
        useBrowserRecommendedResolution: !highResolution,
      });

      if (highResolution) {
        viewer.resolutionScale = Math.min(window.devicePixelRatio || 1, 2);
        viewer.scene.globe.maximumScreenSpaceError = 1;
        viewer.scene.globe.tileCacheSize = 1000;
      }

      viewer.imageryLayers.removeAll();
      viewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: "https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}",
          subdomains: ["1", "2", "3", "4"],
          maximumLevel: 18,
        })
      );
      viewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: "https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}",
          subdomains: ["1", "2", "3", "4"],
          maximumLevel: 18,
        })
      );

      viewer.scene.globe.depthTestAgainstTerrain = false;
      viewer.scene.skyAtmosphere.show = false;
      viewer.scene.fog.enabled = false;
      const credit = viewer.cesiumWidget?.creditContainer as HTMLElement | undefined;
      if (credit) credit.style.display = "none";

      const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
      handler.setInputAction((movement: any) => {
        const picked = viewer.scene.pick(movement.position);
        if (picked?.id?.properties?.raw && onEntityClickRef.current) {
          onEntityClickRef.current(picked.id.properties.raw.getValue());
        }

        const cartesian = viewer.camera.pickEllipsoid(movement.position, viewer.scene.globe.ellipsoid);
        if (!cartesian || !onMapClickRef.current) return;
        const cartographic = Cesium.Cartographic.fromCartesian(cartesian);
        onMapClickRef.current({
          longitude: Cesium.Math.toDegrees(cartographic.longitude),
          latitude: Cesium.Math.toDegrees(cartographic.latitude),
          height: cartographic.height,
        });
      }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

      viewerRef.current = viewer;
      handlerRef.current = handler;
      setReady(true);
    }

    init().catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : String(err));
    });

    return () => {
      cancelled = true;
      handlerRef.current?.destroy();
      handlerRef.current = null;
      if (viewerRef.current && !viewerRef.current.isDestroyed?.()) {
        viewerRef.current.destroy();
      }
      viewerRef.current = null;
    };
  }, [cesiumBaseUrl, highResolution]);

  const draw = useCallback(() => {
    const viewer = viewerRef.current;
    const Cesium = window.Cesium;
    if (!viewer || !Cesium) return;

    viewer.entities.removeAll();

    const normalizedRoute = routePoints.map(normalizePoint).filter(Boolean) as (CesiumMapPoint & {
      longitude: number;
      latitude: number;
    })[];
    const normalizedPoints = points.map(normalizePoint).filter(Boolean) as (CesiumMapPoint & {
      longitude: number;
      latitude: number;
    })[];

    if (normalizedRoute.length >= 2) {
      viewer.entities.add({
        name: "route",
        polyline: {
          positions: normalizedRoute.map((point) =>
            Cesium.Cartesian3.fromDegrees(point.longitude, point.latitude, point.altitude ?? point.height ?? 0)
          ),
          width: 4,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.22,
            color: Cesium.Color.CYAN,
          }),
        },
      });
    }

    normalizedPoints.forEach((point, index) => {
      const color = cssColor(
        Cesium,
        point.color,
        point.type === "aircraft" ? Cesium.Color.fromCssColorString("#00C9A7") : Cesium.Color.fromCssColorString("#25D0FF")
      );
      viewer.entities.add({
        id: String(point.id ?? `${point.longitude}-${point.latitude}-${index}`),
        name: point.name ?? `P${index + 1}`,
        position: Cesium.Cartesian3.fromDegrees(point.longitude, point.latitude, point.altitude ?? point.height ?? 0),
        properties: { raw: point.raw ?? point },
        point: {
          color,
          pixelSize: point.type === "aircraft" ? 14 : 10,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        label: {
          text: point.name ?? "",
          font: "12px sans-serif",
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cesium.Cartesian2(0, -24),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    });

    groups.forEach((group: any, groupIndex) => {
      const elements = group?.elements || group?.children || group?.element_list || [];
      if (!Array.isArray(elements)) return;
      elements.forEach((element: any, elementIndex) => {
        const coords = readCoordinates(element);
        if (coords.length < 2) return;
        viewer.entities.add({
          name: element?.name || `element-${groupIndex}-${elementIndex}`,
          polyline: {
            positions: coords.map(([lng, lat, alt]) => Cesium.Cartesian3.fromDegrees(lng, lat, alt || 0)),
            width: 2,
            material: Cesium.Color.fromCssColorString("#F5B841").withAlpha(0.82),
          },
        });
      });
    });

    flightAreas.forEach((area: any, areaIndex) => {
      const coords = readCoordinates(area);
      if (coords.length < 3) return;
      viewer.entities.add({
        name: area?.name || `flight-area-${areaIndex}`,
        polygon: {
          hierarchy: coords.map(([lng, lat, alt]) => Cesium.Cartesian3.fromDegrees(lng, lat, alt || 0)),
          material: Cesium.Color.fromCssColorString("#00C9A7").withAlpha(0.16),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString("#00C9A7"),
        },
      });
    });

    if (recenterKey !== undefined && recenterKey !== null) {
      cameraReadyRef.current = false;
    }

    if (!cameraReadyRef.current) {
      const target = normalizePoint(focus || normalizedRoute[0] || normalizedPoints[0] || { longitude: 117.227, latitude: 31.82 });
      if (target) {
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(target.longitude, target.latitude, target.height ?? 2800),
          duration: 0.6,
        });
      }
      cameraReadyRef.current = true;
    }
  }, [flightAreas, focus, groups, points, recenterKey, routePoints]);

  useEffect(() => {
    if (ready) draw();
  }, [draw, ready]);

  return (
    <div className={cn("relative h-full min-h-[280px] overflow-hidden bg-bg-primary", className)}>
      <div ref={containerRef} className="absolute inset-0" />
      {!ready && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-primary/80 text-xs text-text-secondary">
          Loading Cesium map...
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-primary/90 px-4 text-center text-xs text-red-danger">
          Cesium failed to load: {error}
        </div>
      )}
    </div>
  );
}
