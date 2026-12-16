import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { CONTENT_SECURITY_POLICY } from "./security-headers";

/**
 * Adds the Content-Security-Policy as a <meta> tag to the built index.html, so
 * the policy applies on any static host. Build only: the Vite dev server needs
 * inline scripts for hot reloading. Hosts that can set headers should also send
 * the policy as a header (see public/_headers and nginx.conf), because
 * frame-ancestors only works there.
 */
function cspMetaTag(): Plugin {
  return {
    name: "csp-meta-tag",
    apply: "build",
    transformIndexHtml(html) {
      const metaPolicy = CONTENT_SECURITY_POLICY.replace(/;\s*frame-ancestors[^;]*/, "");
      const tag = `<meta http-equiv="Content-Security-Policy" content="${metaPolicy}" />`;
      return html.replace(/(<meta charset="UTF-8" \/>)/, `$1\n    ${tag}`);
    },
  };
}

export default defineConfig(({ mode }) => {
  // PORT / HOST come from the environment or a .env file (see .env.example).
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const port = Number(env.PORT) || 3000;
  const host = env.HOST || "localhost";

  return {
    plugins: [react(), cspMetaTag()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "client", "src"),
      },
    },
    root: path.resolve(import.meta.dirname, "client"),
    envDir: import.meta.dirname,
    build: {
      outDir: path.resolve(import.meta.dirname, "dist"),
      emptyOutDir: true,
      sourcemap: false,
      // Emit every asset as a file. Inlined data: URIs (e.g. small font
      // subsets) would be blocked by the CSP's font-src 'self'.
      assetsInlineLimit: 0,
    },
    server: {
      port,
      host,
      strictPort: true,
      fs: { strict: true, deny: ["**/.*"] },
    },
    preview: { port, host, strictPort: true },
  };
});
