import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { headersFor, parseHeaders } from "./scripts/pages-headers";

/** Serves the hosted app's headers (public/_headers) from `vite preview`, so e2e tests run under the real policy. */
function pagesHeaders(): Plugin {
  return {
    name: "ablemath:pages-headers",
    configurePreviewServer(server) {
      const file = path.resolve(server.config.root, server.config.build.outDir, "_headers");
      const rules = existsSync(file) ? parseHeaders(readFileSync(file, "utf8")) : [];
      server.middlewares.use((req, res, next) => {
        const { pathname } = new URL(req.url ?? "/", "http://localhost");
        for (const [name, value] of headersFor(rules, pathname)) res.setHeader(name, value);
        next();
      });
    },
  };
}

/**
 * The Speech Rule Engine (braille, roadmap 2.17) loads its rule files from a CDN by default, and starts doing so the
 * moment it is imported. This points it at the app's own copies (public/sre-mathmaps) instead, so nothing is
 * requested from outside and the Content-Security-Policy stays as it is. It fails the build if the package changes
 * so that the address is no longer found, rather than quietly going back to the CDN.
 */
const SRE_VARIABLES = /speech-rule-engine[\\/]mjs[\\/]common[\\/]variables\.js$/;

function withOwnMathmaps(code: string): string {
  const cdn = /Variables\.url = ['"]https:\/\/cdn\.jsdelivr\.net[^;]*;/;
  const xpath = /Variables\.WGXpath = ['"][^'"]*['"];/;
  if (!cdn.test(code) || !xpath.test(code)) throw new Error("speech-rule-engine changed: check its rule file address");
  return code.replace(cdn, "Variables.url = '/sre-mathmaps';").replace(xpath, "Variables.WGXpath = '';");
}

/**
 * In the dev server's packed copy, `require` looks present (esbuild stands something in for it), so the engine takes
 * itself to be in Node and reaches for it with `eval`, which Trusted Types refuses. A build finds no `require`.
 */
const SRE_EXTERNAL = /speech-rule-engine[\\/]mjs[\\/]common[\\/]system_external\.js$/;

function inTheBrowser(code: string): string {
  const inNode = /typeof process !== ['"]undefined['"] && typeof require !== ['"]undefined['"]/;
  if (!inNode.test(code)) throw new Error("speech-rule-engine changed: check how it looks for Node");
  return code.replace(inNode, "false");
}

function sreOwnMathmaps(): Plugin {
  return {
    name: "ablemath:sre-own-mathmaps",
    // The dev server packs dependencies with esbuild before serving them, and `transform` doesn't see those files:
    // the same change is made while they are packed.
    config: () => ({
      optimizeDeps: {
        esbuildOptions: {
          plugins: [
            {
              name: "ablemath:sre-own-mathmaps",
              setup(build) {
                build.onLoad({ filter: SRE_VARIABLES }, async ({ path: file }) => ({
                  contents: withOwnMathmaps(await readFile(file, "utf8")),
                  loader: "js",
                }));
                build.onLoad({ filter: SRE_EXTERNAL }, async ({ path: file }) => ({
                  contents: inTheBrowser(await readFile(file, "utf8")),
                  loader: "js",
                }));
              },
            },
          ],
        },
      },
    }),
    transform(code, id) {
      return SRE_VARIABLES.test(id) ? { code: withOwnMathmaps(code), map: null } : null;
    },
  };
}

/**
 * The service worker (src/pwa/sw.ts): every file of the build is kept on the device, so AbleMath opens with no
 * internet. Nothing else is ever cached (docs/hosting.md, "Opening with no internet").
 */
function serviceWorker(classes: boolean) {
  return VitePWA({
    strategies: "injectManifest",
    srcDir: "src/pwa",
    filename: "sw.ts",
    // Registered by src/pwa/start.tsx, under Trusted Types. No web app manifest: this is not an installable app yet.
    injectRegister: false,
    manifest: false,
    injectManifest: {
      // `.woff` is left out: every browser with service workers takes the `.woff2` beside it.
      // liblouis (braille for words): its WebAssembly, and its tables in public/liblouis, fetched when first asked.
      globPatterns: ["**/*.{html,js,css,woff2,svg,png,json,wasm}", "liblouis/**"],
      // The math engine is in the main file (about 10 MB before compression).
      maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
      dontCacheBustURLsMatching: /^assets\//,
      rollupFormat: "iife",
      // With classes, the same page fetched from /join too, so it comes with that path's headers (the camera, for
      // scanning a card). Without, there are no joining pages (src/classesOn.ts).
      manifestTransforms: !classes
        ? []
        : [
            (entries) => {
              const page = entries.find((entry) => entry.url === "index.html");
              if (!page) throw new Error("index.html is missing from the service worker's files");
              return { manifest: [...entries, { ...page, url: "join" }], warnings: [] };
            },
          ],
    },
  });
}

export default defineConfig(({ command, mode }) => {
  // On in a production build (and so in `vite preview`); off in the dev server, and in the e2e and class-bench builds
  // (`--mode e2e`) unless a test asks with VITE_SW=on.
  const offline = command === "build" && (mode !== "e2e" || process.env.VITE_SW === "on");
  // Classes, accounts and plans are in the build only when asked for (src/classesOn.ts). Written into the code as a
  // constant, so the class area is left out of a build without them.
  const classes = loadEnv(mode, process.cwd(), "VITE_").VITE_CLASSES === "on";
  return {
    plugins: [react(), tailwindcss(), pagesHeaders(), sreOwnMathmaps(), offline && serviceWorker(classes)],
    define: {
      // Excalidraw reads this at runtime; Vite has no `process` global.
      "process.env.IS_PREACT": JSON.stringify("false"),
      "import.meta.env.VITE_SW_ON": JSON.stringify(offline),
      "import.meta.env.VITE_CLASSES": JSON.stringify(classes ? "on" : ""),
    },
    build: {
      chunkSizeWarningLimit: 3000,
      rollupOptions: {
        output: {
          // Chunks holding any of src/class are named so, and an e2e test holds that the board downloads none of them.
          chunkFileNames: (chunk) =>
            chunk.moduleIds.some((id) => id.includes("/src/class/"))
              ? "assets/class-[name]-[hash].js"
              : "assets/[name]-[hash].js",
        },
      },
    },
  };
});
