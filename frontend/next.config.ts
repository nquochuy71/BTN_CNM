import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const s3PublicBaseUrl = process.env.NEXT_PUBLIC_AWS_S3_PUBLIC_BASE_URL;
const getHostname = (value?: string) => {
  if (!value) return undefined;
  try {
    return new URL(value).hostname;
  } catch {
    return undefined;
  }
};
const s3PublicHostname = getHostname(s3PublicBaseUrl);

const nextConfig: NextConfig = {
  /* config options here */
  basePath: "",
  ...(isProd ? { output: "standalone" } : { output: "standalone" }),
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.amazonaws.com",
      },
      ...(s3PublicHostname
        ? [
            {
              protocol: "https" as const,
              hostname: s3PublicHostname,
            },
          ]
        : []),
      {
        protocol: "https",
        hostname: "ui-avatars.com",
      },
    ],
  },
};

export default nextConfig;
