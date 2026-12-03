import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/org/requests", destination: "/org/operations?tab=requests", permanent: false },
      { source: "/org/bookings", destination: "/org/operations?tab=bookings", permanent: false },
      { source: "/org/technicians", destination: "/org/workforce?view=roster", permanent: false },
      { source: "/org/schedules", destination: "/org/workforce?view=calendar", permanent: false },
      {
        source: "/org/orders",
        has: [{ type: "query", key: "tab", value: "products" }],
        destination: "/org/commerce?tab=products",
        permanent: false,
      },
      {
        source: "/org/orders",
        missing: [{ type: "query", key: "tab", value: "products" }],
        destination: "/org/commerce?tab=orders",
        permanent: false,
      },
      { source: "/org/returns", destination: "/org/commerce?tab=returns", permanent: false },
      {
        source: "/admin/technicians",
        has: [{ type: "query", key: "orgId", value: "(?<orgId>[^/]+)" }],
        destination: "/admin/organizations/:orgId/technicians",
        permanent: false,
      },
      {
        source: "/admin/technicians",
        missing: [{ type: "query", key: "orgId" }],
        destination: "/admin/organizations",
        permanent: false,
      },
    ];
  },
  output:
    process.env.NEXT_BUILD_STANDALONE === "true" ? "standalone" : undefined,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack(config) {
    for (const rule of config.module?.rules ?? []) {
      if (rule && typeof rule === "object" && Array.isArray(rule.oneOf)) {
        for (const oneOfRule of rule.oneOf) {
          if (
            oneOfRule &&
            typeof oneOfRule === "object" &&
            oneOfRule[Symbol.for("__next_css_remove")] === true &&
            Array.isArray(oneOfRule.use) &&
            oneOfRule.use.some(
              (u: unknown) =>
                typeof u === "object" &&
                u !== null &&
                "loader" in u &&
                typeof (u as { loader?: unknown }).loader === "string" &&
                (u as { loader: string }).loader.includes("css-loader"),
            )
          ) {
            oneOfRule.use.push("@tailwindcss/turbopack");
          }
        }
      }
    }
    return config;
  },
};

export default nextConfig;
