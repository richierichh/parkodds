import { copyFileSync } from "node:fs";
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  copyFileSync("node_modules/maplibre-gl/dist/" + file, "public/" + file);
}
export default { output: "export", devIndicators: false };
