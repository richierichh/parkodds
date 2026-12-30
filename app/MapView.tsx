"use client";
import {
  setWorkerUrl,
  Map,
  Marker,
  NavigationControl,
  type GeoJSONSource,
} from "maplibre-gl";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { kinds, pinLabels, type Spot } from "./parking";
import { isGatedGarage, levels, unknown } from "./payment";
import { admit, monitor } from "./admission";
import { center } from "./streets";
import type { Road } from "./activity";

// Allow room for the search bar and the part of the pin above its tip.
const mobileMapTop = 96;

const MapContext = createContext<{
  map?: Map;
  marker: React.RefObject<typeof Marker>;
}>(null);

// Keep one provider instance and one quota lease while the city-specific
// controls, requests and selections reset on each city change.
export default function MapView({
  initialCenter,
  children,
}: {
  initialCenter: readonly [number, number];
  children: React.ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map>();
  const [fallback, disable] = useState(false);
  const [tilted, tilt] = useState(false);
  const marker = useRef(Marker);
  const [error, fail] = useState(false);
  const start = useRef(initialCenter);
  start.current = initialCenter;
  useEffect(() => {
    let m: Map | undefined;
    let released = false;
    const controller = new AbortController();
    let cleanup = () => {};
    let timeout: number;
    const stop = () => {
      if (released) return;
      released = true;
      controller.abort();
      clearTimeout(timeout);
      cleanup();
      m?.remove();
    };
    const restore = () => {
      if (released) return;
      stop();
      setMap(undefined);
      tilt(false);
      disable(true);
    };
    async function mount() {
      const lease = fallback
        ? undefined
        : await admit(controller.signal).catch(() => undefined);
      if (released) return;
      try {
        if (lease) {
          cleanup = monitor(lease, restore);
          const sdk = (await import("mapbox-gl")).default;
          if (released) return;
          if (document.hidden || Date.now() >= lease.expiry || !sdk.supported())
            return restore();
          const view = new sdk.Map({
            container: host.current!,
            accessToken: lease.token,
            style: "mapbox://styles/mapbox/standard",
            config: {
              basemap: {
                lightPreset: "day",
                showPointOfInterestLabels: false,
                show3dObjects: true,
              },
            },
            center: [...start.current],
            zoom: 15,
            pitch: innerWidth > 760 ? 46 : 30,
            minZoom: 10,
            maxZoom: 18,
          });
          view.on("error", () => queueMicrotask(restore));
          view.addControl(
            new sdk.NavigationControl({ showCompass: false }),
            "top-right",
          );
          marker.current = sdk.Marker as unknown as typeof Marker;
          // Restrict shared operations below to the common MapLibre/Mapbox API.
          m = view as unknown as Map;
          timeout = window.setTimeout(restore, 15000);
        } else {
          marker.current = Marker;
          setWorkerUrl("/maplibre-gl-worker.mjs");
          m = new Map({
            container: host.current!,
            attributionControl: { compact: false },
            center: [...start.current],
            zoom: 15,
            pitch: 48,
            minZoom: 10,
            maxZoom: 18,
            style: {
              version: 8,
              sources: {},
              layers: [
                {
                  id: "base",
                  type: "background",
                  paint: { "background-color": "#e2e8ed" },
                },
              ],
            },
          });
          m.addControl(
            new NavigationControl({ showCompass: false }),
            "top-right",
          );
        }
        const current = m;
        current.on("pitchend", () => {
          const pitched = current.getPitch() > 1;
          tilt(pitched);
          if (!lease && current.getLayer("buildings")) {
            current.setLayoutProperty(
              "buildings",
              "visibility",
              pitched ? "visible" : "none",
            );
          }
        });
        current.on("load", () => {
          if (released) return;
          const m = current;
          clearTimeout(timeout);
          if (!lease) {
            // US street overlays cover metered blocks only. Keep the rest of
            // the street grid visible when Mapbox admission is unavailable.
            m.addSource("osm", {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              maxzoom: 19,
              attribution:
                '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            });
            m.addLayer({
              id: "grid",
              type: "raster",
              source: "osm",
              layout: { visibility: "none" },
              paint: { "raster-saturation": -0.75, "raster-opacity": 0.66 },
            });
            m.addSource("openmaptiles", {
              type: "vector",
              url: "https://tiles.openfreemap.org/planet",
              attribution:
                '<a href="https://openfreemap.org/">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            });
            m.addLayer({
              id: "buildings",
              source: "openmaptiles",
              "source-layer": "building",
              type: "fill-extrusion",
              minzoom: 14,
              paint: {
                "fill-extrusion-color": "#a0acb9",
                "fill-extrusion-opacity": 0.62,
                "fill-extrusion-height": [
                  "coalesce",
                  ["get", "render_height"],
                  5,
                ],
                "fill-extrusion-base": [
                  "coalesce",
                  ["get", "render_min_height"],
                  0,
                ],
              },
            });
          }
          tilt(m.getPitch() > 1);
          m.addSource("streets", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          if (!lease)
            m.addLayer({
              id: "curb",
              type: "line",
              source: "streets",
              minzoom: 13,
              layout: { "line-cap": "round" },
              paint: {
                "line-color": "#fdfefe",
                "line-width": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  13,
                  4,
                  15,
                  11,
                  18,
                  24,
                ],
              },
            });
          m.addLayer({
            id: "streets",
            type: "line",
            source: "streets",
            layout: { "line-cap": "round" },
            paint: {
              "line-color": ["get", "color"],
              "line-width": [
                "interpolate",
                ["linear"],
                ["zoom"],
                10,
                1,
                15,
                5,
                18,
                13,
              ],
            },
          });
          m.addLayer({
            id: "focus",
            type: "line",
            source: "streets",
            filter: ["==", "key", -1],
            paint: {
              "line-color": "#1749a8",
              "line-width": 2.5,
              "line-dasharray": [3, 4],
            },
          });
          if (!lease)
            m.addLayer({
              id: "names",
              type: "symbol",
              source: "streets",
              minzoom: 13,
              layout: {
                "symbol-placement": "line",
                "text-field": ["get", "name"],
                "text-font": ["Arial"],
                "text-size": 12,
                "text-offset": [0, -1],
              },
              paint: {
                "text-color": "#344e64",
                "text-halo-color": "#f6f9fb",
                "text-halo-width": 2,
              },
            });
          setMap(m);
        });
      } catch {
        if (lease) restore();
        else fail(true);
      }
    }
    void mount();
    return stop;
  }, [fallback]);
  return (
    <>
      <div id="map" ref={host}>
        {error && "Map unavailable. Use street search."}
      </div>
      {map && (
        <button
          className="pitch"
          aria-label={tilted ? "Switch to 2D" : "Switch to 3D"}
          onClick={() => map.easeTo({ pitch: tilted ? 0 : 50, duration: 550 })}
        >
          {tilted ? "2D" : "3D"}
        </button>
      )}
      <MapContext.Provider value={{ map, marker }}>
        {children}
      </MapContext.Provider>
    </>
  );
}

export function ParkingLayers({
  initialCenter,
  city,
  location,
  gpsFix,
  pickedPoint,
  spots,
  spot,
  openSpot,
  roads,
  selected,
  pick,
  tiers,
  showPrices,
}: {
  initialCenter: readonly [number, number];
  city: string;
  gpsFix?: { point: [number, number]; accuracy: number };
  pickedPoint?: Spot["point"];
  location?: { point: [number, number]; accuracy: number };
  spots: Spot[];
  spot?: Spot;
  openSpot: (s: Spot) => void;
  roads: Pick<Road, "id" | "path" | "name">[];
  selected?: Road;
  tiers: Record<number, number>;
  showPrices: boolean;
  pick: (x: number, y: number) => void;
}) {
  const { map, marker } = useContext(MapContext);
  const handler = useRef(pick);
  handler.current = pick;
  useEffect(() => {
    if (!map) return;
    if (map.getSource("osm")) {
      map.setLayoutProperty(
        "grid",
        "visibility",
        city === "Toronto" ? "none" : "visible",
      );
    }
    map.stop().jumpTo({ center: [...initialCenter], zoom: 15, bearing: 0 });
    const click = (e: { lngLat: { lng: number; lat: number } }) =>
      handler.current(e.lngLat.lng, e.lngLat.lat);
    map.on("click", click);
    return () => {
      map.off("click", click);
    };
  }, [map, initialCenter, city]);
  useEffect(() => {
    if (!map) return;
    const source = map.getSource("streets") as GeoJSONSource;
    source.setData({
      type: "FeatureCollection",
      features: roads.map((r) => ({
        type: "Feature",
        geometry: { type: "LineString", coordinates: r.path },
        properties: {
          name: r.name,
          key: r.id,
          color: (levels[tiers[r.id]] ?? unknown).color,
        },
      })),
    });
  }, [map, roads, tiers]);
  useEffect(() => {
    if (!map) return;
    const pins: Marker[] = [];
    // Keep the selected location in front when pitched streets converge.
    const highlighted =
      spot ?? spots.find((s) => s.road && s.road.id === selected?.id);
    const ordered = highlighted
      ? [highlighted, ...spots.filter((s) => s !== highlighted)]
      : spots;
    function refresh() {
      pins.splice(0).forEach((p) => p.remove());
      if (map!.getZoom() < 13) return;
      const bounds = map!.getBounds();
      const zoom = map!.getZoom();
      const gap = zoom >= 17.5 ? 0 : zoom < 15 ? 78 : zoom < 16.5 ? 64 : 46;
      const placed: { x: number; y: number }[] = [];
      for (const s of ordered) {
        if (!bounds.contains(s.point)) continue;
        const point = map!.project(s.point);
        if (
          point.y < 0 ||
          point.x < 0 ||
          point.x > window.innerWidth ||
          point.y > window.innerHeight + 50
        )
          continue;
        // Increase spacing near the horizon, where distant blocks project closer together.
        const spacing =
          point.y < window.innerHeight / 3 && map!.getPitch() > 20
            ? gap * 1.25
            : gap;
        if (
          spacing &&
          placed.some(
            (p) =>
              Math.abs(point.x - p.x) < spacing &&
              Math.abs(point.y - p.y) < spacing,
          )
        )
          continue;
        placed.push(point);
        const el = document.createElement("button");
        el.className =
          "parking " + s.kind + (s === highlighted ? " active" : "");
        const gated = isGatedGarage(s);
        el.title =
          (s.kind === "garage" && city === "New York"
            ? "Garage or lot"
            : kinds[s.kind]) +
          " · " +
          s.name +
          (gated ? " · Gated, payment required" : "");
        const id = s.meter?.id ?? s.road?.id;
        if (id !== undefined) {
          const level = levels[tiers[id]] ?? unknown;
          el.style.setProperty("--pin", level.color);
          el.dataset.tier = String(tiers[id] ?? -1);
          el.title += s.meter
            ? " · #" + s.meter.code + " · Meter tickets · " + level.name
            : " · Ticketing frequency for unpaid parking: " + level.name;
        }
        el.setAttribute("aria-label", el.title);
        el.setAttribute("aria-pressed", String(s === highlighted));
        const pin = document.createElement("span");
        pin.className = "pin";
        pin.textContent = pinLabels[s.kind];
        if (gated) {
          const lock = document.createElement("img");
          lock.className = "gate-lock";
          lock.src = "/gate-lock.svg";
          lock.alt = "";
          pin.appendChild(lock);
        }
        el.appendChild(pin);
        el.onclick = (e) => {
          e.stopPropagation();
          openSpot(s);
        };
        pins.push(
          new marker.current({ element: el, anchor: "bottom" })
            .setLngLat(s.point)
            .addTo(map!),
        );
      }
    }
    refresh();
    map.on("moveend", refresh);
    map.on("resize", refresh);
    return () => {
      map.off("moveend", refresh);
      map.off("resize", refresh);
      pins.forEach((p) => p.remove());
    };
  }, [map, spots, spot, selected, openSpot, tiers, city]);
  // Recompute the panel offset when the controls move between the side and bottom.
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const query = matchMedia("(max-width: 760px)");
    const sync = () => setMobile(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  // Keep a focused pin above the attribution when the stay controls expand.
  // Leave a manually moved map alone and skip the full-height data panel.
  useEffect(() => {
    const sheet = document.querySelector("section");
    const point =
      location?.point ??
      spot?.point ??
      pickedPoint ??
      (selected && center(selected));
    if (!map || !sheet || !point || innerWidth > 760) return;
    const observer = new ResizeObserver(() => {
      if (innerWidth > 760 || map.isMoving()) return;
      const top = sheet.getBoundingClientRect().top;
      const pin = map.project(point);
      if (
        top < 240 ||
        pin.y < top - 52 ||
        pin.y > top + 120 ||
        Math.abs(pin.x - innerWidth / 2) > 40
      )
        return;
      map.easeTo({
        center: point,
        offset: [
          0,
          Math.min(top - 52, (top + mobileMapTop) / 2) - innerHeight / 2,
        ],
        duration: 200,
      });
    });
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [map, selected, spot, pickedPoint, location, showPrices]);
  // Keep the last GPS fix independent of the destination and camera.
  useEffect(() => {
    if (!map || !gpsFix) return;
    const dot = document.createElement("div");
    dot.className = "gps";
    dot.setAttribute("aria-label", "Last known location");
    dot.innerHTML = "<div></div>";
    const position = new marker.current({ element: dot })
      .setLngLat(gpsFix.point)
      .addTo(map);
    const radius = () => {
      const metresPerPixel =
        (78271.52 * Math.cos((gpsFix.point[1] * Math.PI) / 180)) /
        Math.pow(2, map.getZoom());
      dot.style.setProperty(
        "--size",
        Math.min(2000, (2 * gpsFix.accuracy) / metresPerPixel) + "px",
      );
    };
    radius();
    map.on("zoom", radius);
    return () => {
      map.off("zoom", radius);
      position.remove();
    };
  }, [map, gpsFix]);
  useEffect(() => {
    if (!map) return;
    if (location) {
      map.setFilter("focus", [
        "==",
        "key",
        spot?.meter?.id ?? selected?.id ?? -1,
      ]);
      const bottom =
        document.querySelector("section")?.getBoundingClientRect().top ??
        innerHeight;
      const offset: [number, number] = mobile
        ? [0, (mobileMapTop + bottom - innerHeight) / 2]
        : [190, 0];
      const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      map.stop().flyTo({
        center: location.point,
        zoom: location.accuracy < 50 ? 17.5 : 16,
        offset,
        duration: motion ? 1650 : 0,
        curve: 1.55,
        easing: (t) => t * t * (3 - 2 * t),
      });
      return;
    }
    if (!selected && !spot && !pickedPoint) {
      map.setFilter("focus", ["==", "key", -1]);
      return;
    }
    const point = spot?.point ?? pickedPoint ?? center(selected!);
    map.setFilter("focus", [
      "==",
      "key",
      spot?.meter?.id ?? selected?.id ?? -1,
    ]);
    map.easeTo({
      center: point,
      zoom: spot ? Math.max(map.getZoom(), 16) : 16,
      offset: !mobile
        ? [190, 0]
        : [
            0,
            (mobileMapTop +
              (document.querySelector("section")?.getBoundingClientRect().top ??
                innerHeight) -
              innerHeight) /
              2,
          ],
      duration: 400,
    });
    if (spot) return;
    const element = document.createElement("div");
    element.className = "crosshair";
    const pin = new marker.current({ element }).setLngLat(point).addTo(map);
    return () => {
      pin.remove();
    };
  }, [map, selected, spot, pickedPoint, location, mobile]);
  return null;
}
