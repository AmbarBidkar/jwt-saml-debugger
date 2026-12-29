import { ImageResponse } from "next/og";

export const alt = "JWT and SAML debugger";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#101615", color: "#e4ecea" }}>
        <div style={{ display: "flex", fontSize: 40, marginBottom: 36 }}>
          <span style={{ color: "#f28bab" }}>eyJhbGciOi</span>.<span style={{ color: "#8fb4ff" }}>eyJpc3MiOiJodHRw</span>.<span style={{ color: "#e9b659" }}>dBjftJeZ4CVP</span>
        </div>
        <div style={{ fontSize: 80, fontWeight: 700, letterSpacing: -2 }}>JWT and SAML debugger</div>
        <div style={{ fontSize: 34, marginTop: 24, color: "#9db0aa" }}>Parsed on your device. Nothing is uploaded.</div>
      </div>
    ),
    size,
  );
}
