"use client";
import {
  setWorkerUrl,
  Map,
  Marker,
  NavigationControl,
  type GeoJSONSource,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { center } from "./streets";
import type { Road } from "./activity";

export const colors = ["#54e1b0", "#ffbf56", "#ff7169", "#54617a"];
export const band = (n: number | null) =>
  n === null ? 3 : n < 34 ? 0 : n < 67 ? 1 : 2;

export default function MapView({
  roads,
  selected,
  pick,
  onDensity,
}: {
  roads: (Road & { matches: number; score: number | null })[];
  selected?: Road;
  onDensity: (low: boolean) => void;
  pick: (x: number, y: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map>();
  const [error, fail] = useState(false);
  const handler = useRef(pick);
  handler.current = pick;
  useEffect(() => {
    let m: Map;
    try {
      setWorkerUrl("/maplibre-gl-worker.mjs");
      m = new Map({
        container: host.current!,
        center: [-79.391, 43.649],
        zoom: 15,
        minZoom: 10,
        maxZoom: 18,
        style: {
          version: 8,
          sources: {},
          layers: [
            {
              id: "base",
              type: "background",
              paint: { "background-color": "#101a2c" },
            },
          ],
        },
      });
      m.addControl(new NavigationControl({ showCompass: false }), "top-right");
      m.on("click", (e) => handler.current(e.lngLat.lng, e.lngLat.lat));
      m.on("load", () => {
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
          paint: { "line-color": "white", "line-width": 3 },
        });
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
            "text-color": "#e2ebfa",
            "text-halo-color": "#101a2c",
            "text-halo-width": 2,
          },
        });
        setMap(m);
      });
    } catch {
      fail(true);
    }
    return () => {
      m?.remove();
    };
  }, []);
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
    if (!selected) {
      map.setFilter("focus", ["==", "key", -1]);
      return;
    }
    const point = center(selected);
    map.setFilter("focus", ["==", "key", selected.id]);
    map.easeTo({
      center: point,
      zoom: 16,
      offset: innerWidth > 760 ? [190, 0] : [0, -65],
      duration: 400,
    });
    const pin = new Marker({ color: "#fff" }).setLngLat(point).addTo(map);
    return () => {
      pin.remove();
    };
  }, [map, selected]);
  return (
    <div id="map" ref={host}>
      {error && "Map unavailable. Use street search."}
    </div>
  );
}
