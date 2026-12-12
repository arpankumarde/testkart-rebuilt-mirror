import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { nodePolyfills } from "vite-plugin-node-polyfills";

// React Router 8 with react-router-dom 6's useSearchParams (the project's
// routerSearchParamsV6 setting): a function given to setSearchParams gets the
// hook's own searchParams, as on v6, not a fresh copy. Only the app's files.
function routerSearchParamsV6Plugin() {
  // A virtual module (\0: no other plugin touches it; no extension: the
  // React plugin does not transform it, so it is plain JavaScript).
  const id = "\0floot-router-search-params-v6";
  return {
    name: "floot-router-search-params-v6",
    enforce: "pre",
    resolveId(source, importer) {
      if (source !== "react-router" && source !== "react-router-dom" && source !== "react-router-dom/server") return null;
      if (!importer || importer === id) return null;
      if (/[\\/]node_modules[\\/]/.test(importer)) return null;
      return id;
    },
    load(loaded) {
      if (loaded !== id) return null;
      return [
        'export * from "react-router";',
        'import { useSearchParams as useSearchParamsV8 } from "react-router";',
        'import { useCallback } from "react";',
        "export function useSearchParams(init) {",
        "  const [searchParams, setSearchParams] = useSearchParamsV8(init);",
        "  const set = useCallback((next, options) => setSearchParams(typeof next === \"function\" ? () => next(searchParams) : next, options), [searchParams, setSearchParams]);",
        "  return [searchParams, set];",
        "}",
      ].join("\n");
    },
  };
}

export default defineConfig(() => ({
  plugins: [
    nodePolyfills({
      include: ["stream", "crypto", "process"],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
      protocolImports: true,
    }),
    react(),
    routerSearchParamsV6Plugin(),
  ],
  resolve: {
    alias: [
      { find: /^react-router-dom$/, replacement: "react-router" },
      { find: /^react-router-dom\/server$/, replacement: "react-router" },
    ],
  },
  build: {
    assetsDir: "_assets",
  },
}));
