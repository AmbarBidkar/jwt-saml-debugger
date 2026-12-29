import type { NextConfig } from "next";

// The promise on the page is that nothing leaves the browser. In production
// the browser enforces it: scripts may not open any connection at all.
const csp = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
].join("; ");

const config: NextConfig = {
  // Pin the root so a lockfile in a parent folder is never picked up.
  outputFileTracingRoot: __dirname,
  async headers() {
    if (process.env.NODE_ENV !== "production") return []; // Hot reload needs a socket.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

export default config;
