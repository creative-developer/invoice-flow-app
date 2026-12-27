import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Sends only the origin: an address can hold the token of an emailed link. A header,
  // because a tag in the page comes too late for the first scripts and fonts
  headers: async () => [
    {
      source: "/:path*",
      headers: [{ key: "Referrer-Policy", value: "strict-origin" }],
    },
  ],
  logging: {
    // `next dev` prints the address of each request, and these hold the token of an
    // emailed link
    incomingRequests: { ignore: [/^\/(confirm-email|reset-password)/] },
  },
}

export default nextConfig
