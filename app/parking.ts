import type { MeterInfo } from "./meters";
import type { Road } from "./activity";
import { center, label } from "./streets";
import machines from "../public/machines.json";
import facilities from "../public/facilities.json";
export const kinds = { street: "Street", garage: "Garage", surface: "Lot" };
export const pinLabels = { street: "P", garage: "PG", surface: "PL" };
export type Kind = keyof typeof kinds;
export type Spot = {
  kind: Kind;
  point: [number, number];
  name: string;
  number?: string;
  capacity?: string;
  url?: string;
  road?: Road;
  meter?: MeterInfo;
  count?: number;
};
export function parking(roads: Road[]): Spot[] {
  const counts: Record<number, number> = machines;
  return [
    ...(facilities as Spot[]),
    ...roads
      .filter((r) => counts[r.id])
      .map((road) => ({
        kind: "street" as const,
        point: center(road),
        name: label(road),
        road,
        count: counts[road.id],
      })),
  ];
}
