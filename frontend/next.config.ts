import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    /* config options here */
    output: "export",
    images: {
        domains: ["res.cloudinary.com"],
    },
};

export default nextConfig;
