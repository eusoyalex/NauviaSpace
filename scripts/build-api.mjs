import { build } from "esbuild";

await build({
  entryPoints: ["server.ts"],
  outfile: "api/_server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  packages: "external",
  external: ["vite"],
});

console.log("[build-api] Bundled api/_server.mjs successfully.");
