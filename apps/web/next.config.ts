import { varlockNextConfigPlugin } from "@varlock/nextjs-integration/plugin";
import type { NextConfig } from "next";

const withVarlock = varlockNextConfigPlugin();

const nextConfig: NextConfig = {
  typedRoutes: true,
  reactCompiler: true,
  // @polar-sh/sdk lazily imports optional peers (ioredis, OpenTelemetry) that bundlers cannot resolve
  serverExternalPackages: ["@polar-sh/sdk"],
};

export default withVarlock(nextConfig);
