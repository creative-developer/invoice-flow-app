import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  headers: () => [
    {
      source: "/:path*",
      headers: [
        // Sends only the origin: an address can hold the token of an emailed link.
        // In a header, because a page asks for its scripts before a <meta> applies
        { key: "Referrer-Policy", value: "strict-origin" },
      ],
    },
  ],
}

export default nextConfig
