import { varlockNextConfigPlugin } from "@varlock/nextjs-integration/plugin";
import type { NextConfig } from "next";

const withVarlock = varlockNextConfigPlugin();

const nextConfig: NextConfig = {
  // Every route prerenders to a static shell. Personal data comes from the API.
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  redirects: () => [
    { destination: "/dashboard", permanent: false, source: "/" },
  ],
  // @polar-sh/sdk lazily imports optional peers (ioredis, OpenTelemetry) that bundlers cannot resolve
  serverExternalPackages: ["@polar-sh/sdk"],
  typedRoutes: true,
};

export default withVarlock(nextConfig);
