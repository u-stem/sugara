import { withSentryConfig } from "@sentry/nextjs/config";
import withSerwistInit from "@serwist/next";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// CSP is now set in proxy.ts with per-request nonce for XSS protection.

const securityHeaders = [
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  // `next dev` otherwise writes AGENTS.md / CLAUDE.md into apps/web on every start,
  // leaving untracked files after local dev and E2E runs. Agent guidance for this
  // repo lives in the root CLAUDE.md.
  agentRules: false,
  transpilePackages: ["@sugara/api", "@sugara/shared"],
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "date-fns",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-popover",
      "@radix-ui/react-select",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "@tanstack/react-query",
      "@supabase/supabase-js",
      "react-day-picker",
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
    // Next.js blocks private IPs (127.0.0.1) for SSRF prevention
    unoptimized: process.env.NODE_ENV === "development",
  },
  webpack: (webpackConfig) => {
    // unzipper (via exceljs) requires this optional peer lazily inside its S3
    // helper, which we never call. It is not installed, so webpack must not try
    // to resolve it when bundling exceljs for the server.
    webpackConfig.resolve.alias = {
      ...webpackConfig.resolve.alias,
      "@aws-sdk/client-s3": false,
    };
    return webpackConfig;
  },
  headers: async () => [
    {
      source: "/(.*)",
      headers: securityHeaders,
    },
  ],
};

const withNextIntl = createNextIntlPlugin();

const config = withNextIntl(
  withSerwistInit({
    swSrc: "app/sw.ts",
    swDest: "public/sw.js",
    // Bump revision when app/offline/page.tsx content changes
    additionalPrecacheEntries: [{ url: "/offline", revision: "1" }],
  })(nextConfig),
);

// withSentryConfig must wrap the outermost config so source-map upload and the
// Sentry webpack plugin see the final build. Source maps are uploaded only when
// SENTRY_AUTH_TOKEN is present (build-time only); otherwise the plugin no-ops.
export default withSentryConfig(config, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  webpack: {
    // We have no Vercel Cron Jobs; keep auto-monitor instrumentation off.
    automaticVercelMonitors: false,
    // Strip Sentry SDK debug logging and performance tracing from the client
    // bundle; we only use Sentry for error monitoring, not tracing.
    treeshake: { removeDebugLogging: true, removeTracing: true },
  },
});
