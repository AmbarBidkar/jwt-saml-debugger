/** Decodes Base64 or Base64URL, with or without padding. Throws on bad input. */
export function base64ToBytes(input: string): Uint8Array<ArrayBuffer> {
  const compact = input.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]*$/.test(compact) || compact.length % 4 === 1) throw new Error("Not valid Base64");
  return Uint8Array.from(atob(compact), (c) => c.charCodeAt(0));
}

/** Strict UTF-8, so binary data fails loudly instead of turning into "�". */
export function bytesToText(bytes: Uint8Array<ArrayBuffer>): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function textToBase64(text: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export const textToBase64Url = (text: string) =>
  textToBase64(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
