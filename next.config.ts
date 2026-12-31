import type { NextConfig } from "next";
import { wgslTurbopackRule } from "@vgpu/wgsl/next";

// Every route that builds the agent can run a turn (the chat routes start and resume
// them; /api/libfx continues them from the queue), so each needs the tariff files the
// workspace mounts at /ports and just-bash's runtime assets. Only the Markdown is mounted;
// the original PDFs and their images stay out of the function bundle.
const agentAssets = ["./data/ports/**/*.md", "./node_modules/just-bash/dist/**/*"];

// The app and the admin site are this same deployment on their own hostnames, without the landing page.
const appUrl = process.env.APP_SITE_URL;
const hosts = (...urls: (string | undefined)[]) => urls.flatMap(url => url ? [{ type: "host" as const, value: new URL(url).hostname }] : []);
const onAdminHost = hosts(process.env.ADMIN_SITE_URL);
const appHosts = hosts(appUrl, process.env.ADMIN_SITE_URL);

const nextConfig: NextConfig = {
  serverExternalPackages: ["just-bash"],
  devIndicators: { position: "bottom-right" },
  // The landing page's .wgsl imports are prepared at build time, so the browser never ships the WGSL parser.
  turbopack: { rules: { "*.wgsl": wgslTurbopackRule() } },
  outputFileTracingIncludes: {
    "/api/chat": agentAssets,
    "/api/chat/*": agentAssets,
    "/api/libfx": agentAssets,
    // Settings > Source Files shows the originals too.
    "/api/source-files/*": ["./data/ports/**/*"],
    // Bun, for its image optimiser, and the script it runs.
    "/api/site-media": ["./node_modules/@oven/bun-linux-x64/bin/bun", "./src/lib/site/optimise.bun.ts"],
  },
  async redirects() {
    return [
      ...appHosts.map(host => ({ source: "/", has: [host], destination: "/dashboard", permanent: false })),
      // Once the app has its own address, every other one sends its pages there.
      ...(appUrl ? ["/login", "/sign-up", "/reset-password", "/dashboard/:path*"] : []).map(source => ({ source, missing: appHosts, destination: `${appUrl}${source}`, permanent: false })),
    ];
  },
  async headers() {
    return onAdminHost.length ? [{ source: "/:path*", has: onAdminHost, headers: [{ key: "X-Robots-Tag", value: "noindex" }] }] : [];
  },
  // PostHog goes through our own origin, so ad blockers don't drop events and replays. The asset rules
  // must precede the catch-all. PostHog's API paths end in "/", which Next would otherwise 308-redirect.
  async rewrites() {
    return [
      { source: "/ahoy/static/:path*", destination: "https://us-assets.i.posthog.com/static/:path*" },
      { source: "/ahoy/array/:path*", destination: "https://us-assets.i.posthog.com/array/:path*" },
      { source: "/ahoy/:path*", destination: "https://us.i.posthog.com/:path*" },
    ];
  },
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
