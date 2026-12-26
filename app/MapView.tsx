"use client";
import {
  setWorkerUrl,
  Map,
  Marker,
  NavigationControl,
  type GeoJSONSource,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { kinds, pinLabels, type Spot } from "./parking";
import { isGatedGarage } from "./payment";
import { admit, monitor } from "./admission";
import { center } from "./streets";
import type { Road } from "./activity";

export const colors = ["#219476", "#d58a2b", "#dd6050", "#b2bfcd"];
export const band = (n: number | null) =>
  n === null ? 3 : n < 34 ? 0 : n < 67 ? 1 : 2;

export default function MapView({
  location,
  spots,
  spot,
  openSpot,
  roads,
  selected,
  pick,
  onDensity,
}: {
  location?: { point: [number, number]; accuracy: number };
  spots: Spot[];
  spot?: Spot;
  openSpot: (s: Spot) => void;
  roads: (Road & { matches: number; score: number | null })[];
  selected?: Road;
  onDensity: (low: boolean) => void;
  pick: (x: number, y: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map>();
  const [fallback, disable] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [tilted, tilt] = useState(false);
  const marker = useRef(Marker);
  const [error, fail] = useState(false);
  const handler = useRef(pick);
  handler.current = pick;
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
      setImmersive(false);
      tilt(false);
      disable(true);
    };
    const preview = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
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
            center: [-79.391, 43.649],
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
            center: [-79.391, 43.649],
            zoom: 15,
            pitch: preview ? 48 : 0,
            minZoom: 10,
            maxZoom: 18,
            style: {
              version: 8,
              sources: {},
              layers: [
                {
                  id: "base",
                  type: "background",
                  paint: { "background-color": "#e8eef3" },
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
          if (!lease && preview && current.getLayer("buildings")) {
            current.setLayoutProperty("buildings", "visibility", pitched ? "visible" : "none");
          }
        });
        current.on("click", (e) => handler.current(e.lngLat.lng, e.lngLat.lat));
        current.on("load", () => {
          if (released) return;
          const m = current;
          clearTimeout(timeout);
          setImmersive(!!lease || preview);
          if (!lease && preview) {
            m.addSource("openmaptiles", {
              type: "vector",
              url: "https://tiles.openfreemap.org/planet",
              attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> © <a href="https://openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            });
            m.addLayer({
              id: "buildings",
              source: "openmaptiles",
              "source-layer": "building",
              type: "fill-extrusion",
              minzoom: 14,
              paint: {
                "fill-extrusion-color": "#596675",
                "fill-extrusion-opacity": 0.68,
                "fill-extrusion-height": ["coalesce", ["get", "render_height"], 5],
                "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              },
            });
          }
          tilt(m.getPitch() > 1);
          m.addSource("streets", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          m.addSource("density", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
          m.addLayer({
            id: "density",
            type: "heatmap",
            source: "density",
            maxzoom: 13,
            paint: {
              "heatmap-weight": [
                "interpolate",
                ["linear"],
                ["get", "count"],
                0,
                0,
                25,
                1,
              ],
              "heatmap-radius": 22,
              "heatmap-opacity": [
                "interpolate",
                ["linear"],
                ["zoom"],
                12,
                0.8,
                13,
                0,
              ],
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "transparent",
                0.2,
                colors[0],
                0.5,
                colors[1],
                1,
                colors[2],
              ],
            },
          });
          m.on("zoom", () => onDensity(m.getZoom() < 13));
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
              "line-color": ["step", ["zoom"], colors[3], 13, ["get", "color"]],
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
  useEffect(() => {
    if (!map) return;
    const source = map.getSource("streets") as GeoJSONSource;
    (map.getSource("density") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: roads
        .filter((r) => r.score !== null)
        .map((r) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: center(r) },
          properties: { count: r.matches },
        })),
    });
    source.setData({
      type: "FeatureCollection",
      features: roads.map((r) => ({
        type: "Feature",
        geometry: { type: "LineString", coordinates: r.path },
        properties: { name: r.name, key: r.id, color: colors[band(r.score)] },
      })),
    });
  }, [map, roads]);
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
      const gap = zoom >= 17.5 ? 0 : zoom < 15 ? 64 : zoom < 16.5 ? 50 : 42;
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
          kinds[s.kind] + " · " + s.name + (gated ? " · Gated, payment required" : "");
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
  }, [map, spots, spot, selected, openSpot]);
  useEffect(() => {
    if (!map) return;
    if (location) {
      map.setFilter("focus", ["==", "key", selected?.id ?? -1]);
      const dot = document.createElement("div");
      dot.className = "gps";
      dot.innerHTML = "<div></div>";
      const position = new marker.current({ element: dot })
        .setLngLat(location.point)
        .addTo(map);
      const radius = () => {
        const metresPerPixel =
          (78271.52 * Math.cos((location.point[1] * Math.PI) / 180)) /
          Math.pow(2, map.getZoom());
        dot.style.setProperty(
          "--size",
          Math.min(2000, (2 * location.accuracy) / metresPerPixel) + "px",
        );
      };
      radius();
      map.on("zoom", radius);
      const mobile = innerWidth <= 760;
      const bottom =
        document.querySelector("section")?.getBoundingClientRect().top ??
        innerHeight;
      const offset: [number, number] = mobile
        ? [0, (150 + bottom - innerHeight) / 2]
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
      return () => {
        map.off("zoom", radius);
        position.remove();
      };
    }
    if (!selected && !spot) {
      map.setFilter("focus", ["==", "key", -1]);
      return;
    }
    const point = spot?.point ?? center(selected!);
    map.setFilter("focus", ["==", "key", selected?.id ?? -1]);
    map.easeTo({
      center: point,
      zoom: spot ? Math.max(map.getZoom(), 16) : 16,
      offset:
        innerWidth > 760
          ? [190, 0]
          : [
              0,
              (195 +
                (document.querySelector("section")?.getBoundingClientRect()
                  .top ?? innerHeight) -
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
  }, [map, selected, spot, location]);
  return (
    <>
      <div id="map" ref={host}>
        {error && "Map unavailable. Use street search."}
      </div>
      {immersive && map && (
        <button
          className="pitch"
          aria-label={tilted ? "Switch to 2D" : "Switch to 3D"}
          onClick={() => map.easeTo({ pitch: tilted ? 0 : 50, duration: 550 })}
        >
          {tilted ? "2D" : "3D"}
        </button>
      )}
    </>
  );
}
