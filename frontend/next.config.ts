import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const nextConfig: NextConfig = {
  output: "standalone",
  basePath:
    process.env.NEXT_PUBLIC_BASE_PATH ||
    (isProd ? "/Project-Cong-Nghe-Moi-Zalo" : ""),
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "ui-avatars.com",
      },
    ],
  },
};

export default nextConfig;
