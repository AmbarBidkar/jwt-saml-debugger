import { base64ToBytes, bytesToText } from "./encoding";

export type SamlEncoding = "Raw XML" | "Base64" | "Base64 + DEFLATE";

export interface SamlSummary {
  /** Root element, such as Response, Assertion or AuthnRequest. */
  kind: string;
  issuer?: string;
  nameId?: string;
  nameIdFormat?: string;
  audiences: string[];
  acsUrl?: string;
  /** Seconds since the epoch. */
  notBefore?: number;
  notOnOrAfter?: number;
  issuedAt?: number;
  status?: string;
  statusMessage?: string;
  inResponseTo?: string;
  sessionIndex?: string;
  /** Elements that carry a signature, by local name. */
  signed: string[];
  encrypted: boolean;
  attributes: { name: string; friendlyName?: string; values: string[] }[];
}

export type DecodedSaml =
  | { ok: true; encoding: SamlEncoding; document: Document; summary: SamlSummary }
  | { ok: false; error: string };

async function inflateRaw(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    // A few kilobytes of DEFLATE can expand to gigabytes.
    if (size > 5_000_000) {
      await reader.cancel();
      throw new Error("Too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

const looksLikeXml = (text: string) => /^\uFEFF?\s*</.test(text);

/** Accepts raw XML, a bare Base64 value, or a whole form body or redirect URL that contains one. */
async function toXml(input: string): Promise<{ xml: string; encoding: SamlEncoding }> {
  if (looksLikeXml(input)) return { xml: input.trim(), encoding: "Raw XML" };

  let value = /(?:^|[?&\s])SAML(?:Response|Request)=([^&\s]+)/.exec(input)?.[1] ?? input.trim();
  if (/%[0-9a-f]{2}/i.test(value)) value = decodeURIComponent(value);
  const bytes = base64ToBytes(value);
  try {
    const text = bytesToText(bytes);
    if (looksLikeXml(text)) return { xml: text.trim(), encoding: "Base64" };
  } catch {
    // Not text, so it may be compressed (the HTTP-Redirect binding).
  }
  const text = bytesToText(await inflateRaw(bytes));
  if (!looksLikeXml(text)) throw new Error("Not XML");
  return { xml: text.trim(), encoding: "Base64 + DEFLATE" };
}

const parseTime = (value: string | null | undefined) => {
  const ms = value ? Date.parse(value) : NaN;
  return Number.isNaN(ms) ? undefined : ms / 1000;
};

function summarize(doc: Document): SamlSummary {
  const root = doc.documentElement;
  // Prefixes vary between vendors (saml:, saml2:, none), so match local names.
  const all = (name: string, scope: Document | Element = doc) => [...scope.getElementsByTagNameNS("*", name)];
  const first = (name: string, scope?: Document | Element) => all(name, scope)[0];
  const text = (el: Element | undefined) => el?.textContent?.trim() || undefined;
  const attr = (el: Element | undefined, name: string) => el?.getAttribute(name) || undefined;

  const assertion = root.localName === "Assertion" ? root : first("Assertion");
  const conditions = first("Conditions");
  const confirmation = first("SubjectConfirmationData");
  const nameId = first("NameID");
  const statusCodes = all("StatusCode").map((el) => el.getAttribute("Value")?.split(":").pop()).filter(Boolean);

  return {
    kind: root.localName,
    issuer: text(first("Issuer", assertion ?? root) ?? first("Issuer")),
    nameId: text(nameId),
    nameIdFormat: attr(nameId, "Format")?.split(":").pop(),
    audiences: all("Audience").map(text).filter((v) => v !== undefined),
    acsUrl: attr(confirmation, "Recipient") ?? attr(root, "AssertionConsumerServiceURL") ?? (root.localName === "Response" ? attr(root, "Destination") : undefined),
    notBefore: parseTime(attr(conditions, "NotBefore")),
    notOnOrAfter: parseTime(attr(conditions, "NotOnOrAfter") ?? attr(confirmation, "NotOnOrAfter")),
    issuedAt: parseTime(attr(root, "IssueInstant")),
    status: statusCodes.join(" / ") || undefined,
    statusMessage: text(first("StatusMessage")),
    inResponseTo: attr(root, "InResponseTo") ?? attr(confirmation, "InResponseTo"),
    sessionIndex: attr(first("AuthnStatement"), "SessionIndex"),
    signed: all("Signature").map((el) => el.parentElement?.localName).filter((v) => v !== undefined),
    encrypted: all("EncryptedAssertion").length > 0,
    attributes: all("Attribute")
      .filter((el) => el.parentElement?.localName === "AttributeStatement")
      .map((el) => ({
        name: el.getAttribute("Name") ?? "(unnamed)",
        friendlyName: attr(el, "FriendlyName"),
        values: all("AttributeValue", el).map((v) => v.textContent?.trim() ?? ""),
      })),
  };
}

export async function decodeSaml(input: string): Promise<DecodedSaml | null> {
  if (!input.trim()) return null;
  let decoded: Awaited<ReturnType<typeof toXml>>;
  try {
    decoded = await toXml(input);
  } catch {
    return { ok: false, error: "This is neither XML nor Base64-encoded XML. Paste the whole SAMLResponse value, or the XML itself." };
  }
  // SAML never needs a DTD, and entity expansion is a classic XML attack.
  if (/<!DOCTYPE/i.test(decoded.xml)) return { ok: false, error: "The XML contains a DOCTYPE. SAML does not allow one, so it was not parsed." };

  const document = new DOMParser().parseFromString(decoded.xml, "application/xml");
  if (document.getElementsByTagName("parsererror").length) {
    return { ok: false, error: "The XML is not well formed. It may have been cut off while copying." };
  }
  return { ok: true, encoding: decoded.encoding, document, summary: summarize(document) };
}

const escapeText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttribute = (s: string) => escapeText(s).replace(/"/g, "&quot;");

/** Child nodes worth showing: elements, comments and non-blank text. */
export const visibleChildren = (el: Element) =>
  [...el.childNodes].filter((n) => n.nodeType === 1 || n.nodeType === 8 || ((n.nodeType === 3 || n.nodeType === 4) && n.textContent?.trim()));

export function formatXml(node: Node, depth = 0): string {
  const pad = "  ".repeat(depth);
  if (node.nodeType === 8) return `${pad}<!--${node.textContent}-->`;
  if (node.nodeType !== 1) return pad + escapeText(node.textContent?.trim() ?? "");
  const el = node as Element;
  const open = el.tagName + [...el.attributes].map((a) => ` ${a.name}="${escapeAttribute(a.value)}"`).join("");
  const children = visibleChildren(el);
  if (!children.length) return `${pad}<${open}/>`;
  if (children.every((c) => c.nodeType !== 1 && c.nodeType !== 8)) return `${pad}<${open}>${escapeText(el.textContent!.trim())}</${el.tagName}>`;
  return [`${pad}<${open}>`, ...children.map((c) => formatXml(c, depth + 1)), `${pad}</${el.tagName}>`].join("\n");
}

/** A fresh sample on every call, so its validity window is always current. */
export function sampleSamlXml(now = Date.now()): string {
  const iso = (offsetMinutes: number) => new Date(now + offsetMinutes * 60_000).toISOString().replace(/\.\d+Z$/, "Z");
  const acs = "https://app.example.com/saml/acs";
  return `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_r5f1c" Version="2.0" IssueInstant="${iso(-1)}" Destination="${acs}" InResponseTo="_req7a90"><saml:Issuer>https://idp.example.com/metadata</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status><saml:Assertion ID="_a83bd" Version="2.0" IssueInstant="${iso(-1)}"><saml:Issuer>https://idp.example.com/metadata</saml:Issuer><ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:SignedInfo><ds:CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/><ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><ds:Reference URI="#_a83bd"><ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><ds:DigestValue>c2FtcGxlIGRpZ2VzdA==</ds:DigestValue></ds:Reference></ds:SignedInfo><ds:SignatureValue>c2FtcGxlIHNpZ25hdHVyZSwgZG9lcyBub3QgdmVyaWZ5</ds:SignatureValue></ds:Signature><saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">zoe@example.com</saml:NameID><saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData InResponseTo="_req7a90" NotOnOrAfter="${iso(5)}" Recipient="${acs}"/></saml:SubjectConfirmation></saml:Subject><saml:Conditions NotBefore="${iso(-2)}" NotOnOrAfter="${iso(5)}"><saml:AudienceRestriction><saml:Audience>https://app.example.com/saml/metadata</saml:Audience></saml:AudienceRestriction></saml:Conditions><saml:AuthnStatement AuthnInstant="${iso(-1)}" SessionIndex="_s41e7"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:PasswordProtectedTransport</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement><saml:AttributeStatement><saml:Attribute Name="email"><saml:AttributeValue>zoe@example.com</saml:AttributeValue></saml:Attribute><saml:Attribute Name="urn:oid:2.16.840.1.113730.3.1.241" FriendlyName="displayName"><saml:AttributeValue>Zoë Example</saml:AttributeValue></saml:Attribute><saml:Attribute Name="groups"><saml:AttributeValue>engineering</saml:AttributeValue><saml:AttributeValue>on-call</saml:AttributeValue></saml:Attribute></saml:AttributeStatement></saml:Assertion></samlp:Response>`;
}
