import { base64ToBytes, bytesToText, textToBase64Url } from "./encoding";

export interface JwtPart {
  /** Decoded JSON source, exactly as it was in the token. */
  json?: string;
  value?: Record<string, unknown>;
  error?: string;
}

export interface DecodedJwt {
  /** The raw dot-separated segments, for coloring. */
  segments: string[];
  header: JwtPart;
  payload: JwtPart;
  signature: string;
  /** A problem with the token as a whole. */
  error?: string;
  notes: string[];
}

/** Drops whitespace, quotes and a "Bearer" or "Authorization:" prefix that came along with the paste. */
export function cleanToken(input: string): string {
  return input.trim().replace(/^authorization:\s*/i, "").replace(/^bearer\s+/i, "").replace(/^["']|["',;]+$/g, "").replace(/\s+/g, "");
}

function decodePart(segment: string | undefined, name: string): JwtPart {
  if (!segment) return { error: `The ${name} is empty.` };
  let json: string;
  try {
    json = bytesToText(base64ToBytes(segment));
  } catch {
    return { error: `The ${name} is not valid Base64URL. A character may be missing or changed.` };
  }
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return { json, error: `The ${name} is JSON, but not an object.` };
    return { json, value: value as Record<string, unknown> };
  } catch {
    return { error: `The ${name} decodes, but the result is not JSON.` };
  }
}

export function decodeJwt(input: string): DecodedJwt | null {
  const token = cleanToken(input);
  if (!token) return null;
  const segments = token.split(".");
  const result: DecodedJwt = { segments, header: {}, payload: {}, signature: segments[2] ?? "", notes: [] };

  if (segments.length === 5) {
    result.header = decodePart(segments[0], "header");
    result.error = "This is an encrypted token (JWE). Only its header can be read without the key.";
    return result;
  }
  if (segments.length !== 3) {
    result.error = `A JWT has 3 parts separated by dots. This has ${segments.length}.`;
    if (segments.length === 1) return result;
  }
  result.header = decodePart(segments[0], "header");
  result.payload = decodePart(segments[1], "payload");

  const alg = result.header.value?.alg;
  if (typeof alg === "string" && alg.toLowerCase() === "none") {
    result.notes.push('The algorithm is "none", so the token is unsigned and anyone could have written it.');
  } else if (segments.length === 3 && !segments[2]) {
    result.notes.push("The signature is empty.");
  }
  const claims = result.payload.value;
  if (claims) {
    if (claims.exp === undefined) result.notes.push("There is no exp claim, so the token never expires on its own.");
    for (const name of ["exp", "nbf", "iat"]) {
      const v = claims[name];
      if (v === undefined) continue;
      if (typeof v !== "number") result.notes.push(`${name} should be a number of seconds, but it is a ${Array.isArray(v) ? "list" : typeof v}.`);
      else if (v > 1e11) result.notes.push(`${name} looks like milliseconds. The JWT standard uses seconds.`);
    }
  }
  return result;
}

/** A usable timestamp claim in seconds, or undefined. */
export function numericDate(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export const CLAIMS: Record<string, string> = {
  iss: "Issuer: who created and signed the token",
  sub: "Subject: the user or service the token is about",
  aud: "Audience: who the token is meant for. Reject it if that is not you",
  exp: "Expires: the token is invalid from this moment",
  nbf: "Not before: the token is invalid until this moment",
  iat: "Issued at: when the token was created",
  jti: "Token ID: unique, so a replay can be spotted",
  scope: "Scopes: what the token allows, separated by spaces",
  scp: "Scopes: what the token allows",
  azp: "Authorized party: the client the token was issued to",
  client_id: "Client the token was issued to",
  nonce: "Ties an ID token to the login request that asked for it",
  auth_time: "When the user last actually signed in",
  amr: "How the user signed in, such as pwd, otp or mfa",
  acr: "Assurance level of the sign-in",
  sid: "Session ID at the identity provider",
  name: "Display name",
  email: "Email address",
  email_verified: "Whether the provider has verified the email address",
  roles: "Roles granted to the subject",
  groups: "Groups the subject belongs to",
  alg: "Algorithm used to sign the token",
  typ: "Type of token",
  kid: "Key ID: which of the issuer's keys signed it",
};

/** A fresh sample on every call, so its countdown is always live. */
export function sampleJwt(now = Math.floor(Date.now() / 1000)): string {
  const header = { alg: "RS256", typ: "JWT", kid: "demo-key-2026" };
  const payload = {
    iss: "https://idp.example.com",
    sub: "user_8f3k2",
    aud: "https://api.example.com",
    iat: now - 300,
    nbf: now - 300,
    exp: now + 3300,
    jti: "b7e1c0de-51a4-4c1e-9d0f-2a6f0e8c7d11",
    scope: "openid profile orders:read",
    amr: ["pwd", "otp"],
    name: "Zoë Example",
    email: "zoe@example.com",
  };
  const signature = textToBase64Url("This is a sample signature and it does not verify against any key.");
  return [textToBase64Url(JSON.stringify(header)), textToBase64Url(JSON.stringify(payload)), signature].join(".");
}
