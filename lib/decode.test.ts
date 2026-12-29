import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { textToBase64, textToBase64Url } from "./encoding";
import { formatJson, jsonToString } from "./json";
import { cleanToken, decodeJwt, sampleJwt } from "./jwt";
import { decodeSaml, formatXml, sampleSamlXml } from "./saml";
import { formatDuration, getValidity } from "./time";

const jwt = (header: unknown, payload: unknown, signature = "c2ln") => `${textToBase64Url(JSON.stringify(header))}.${textToBase64Url(JSON.stringify(payload))}.${signature}`;

describe("JWT", () => {
  it("decodes the well-known RFC 7519 example", () => {
    const t = "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const d = decodeJwt(t)!;
    expect(d.error).toBeUndefined();
    expect(d.header.value).toEqual({ typ: "JWT", alg: "HS256" });
    expect(d.payload.value).toEqual({ iss: "joe", exp: 1300819380, "http://example.com/is_root": true });
  });

  it("round-trips the sample, including non-ASCII text", () => {
    const d = decodeJwt(sampleJwt(1_800_000_000))!;
    expect(d.payload.value).toMatchObject({ name: "Zoë Example", exp: 1_800_003_300 });
    expect(d.notes).toEqual([]);
  });

  it("cleans up what gets pasted along", () => {
    expect(cleanToken('Authorization: Bearer a.b\n  .c')).toBe("a.b.c");
    expect(cleanToken('"a.b.c",')).toBe("a.b.c");
  });

  it("explains malformed tokens without throwing", () => {
    expect(decodeJwt("   ")).toBeNull();
    expect(decodeJwt("hello")!.error).toMatch(/This has 1/);
    expect(decodeJwt("a.b.c.d.e")!.error).toMatch(/JWE/);
    expect(decodeJwt("e30.%%%.x")!.payload.error).toMatch(/Base64URL/);
    expect(decodeJwt(`e30.${textToBase64Url("nope")}.x`)!.payload.error).toMatch(/not JSON/);
    expect(decodeJwt(`e30.${textToBase64Url("[1]")}.x`)!.payload.error).toMatch(/not an object/);
    const partial = decodeJwt(jwt({ alg: "HS256" }, { exp: 1 }).slice(0, -8) + "!.x")!;
    expect(partial.header.value).toEqual({ alg: "HS256" });
  });

  it("notes risky or odd tokens", () => {
    expect(decodeJwt(jwt({ alg: "none" }, { exp: 1 }, ""))!.notes[0]).toMatch(/unsigned/);
    expect(decodeJwt(jwt({ alg: "HS256" }, {}))!.notes[0]).toMatch(/never expires/);
    expect(decodeJwt(jwt({ alg: "HS256" }, { exp: 1_800_000_000_000 }))!.notes[0]).toMatch(/milliseconds/);
    expect(decodeJwt(jwt({ alg: "HS256" }, { exp: "1800000000" }))!.notes[0]).toMatch(/it is a string/);
  });
});

describe("JSON formatting", () => {
  it("matches JSON.stringify and survives tricky strings", () => {
    const v = { a: [1, -2.5e3, { b: null }], "c:{,": 'x"\\,}', d: {}, e: [], f: true };
    expect(jsonToString(formatJson(JSON.stringify(v)))).toBe(JSON.stringify(v, null, 2).replace("-2500", "-2500"));
  });

  it("keeps large integers exact", () => {
    expect(jsonToString(formatJson('{"id":12345678901234567890}'))).toContain("12345678901234567890");
  });
});

describe("time", () => {
  it("formats durations with two units", () => {
    expect([0, 9, 725, 3600, 3780, 187200].map(formatDuration)).toEqual(["0s", "9s", "12m 5s", "1h", "1h 3m", "2d 4h"]);
  });

  it("classifies validity, treating the expiry instant as expired", () => {
    expect(getValidity(100, 50, 160)).toEqual({ state: "valid", text: "Expires in 1m" });
    expect(getValidity(160, 50, 160).state).toBe("expired");
    expect(getValidity(10, 50, 160).state).toBe("not-yet");
    expect(getValidity(10).state).toBe("unbounded");
  });
});

describe("SAML", () => {
  const now = Date.parse("2026-12-24T10:00:00Z");
  const xml = sampleSamlXml(now);
  const summaryOf = async (input: string) => {
    const r = await decodeSaml(input);
    if (!r?.ok) throw new Error(r?.error ?? "empty");
    return r;
  };

  it("extracts the summary", async () => {
    const { summary, encoding } = await summaryOf(xml);
    expect(encoding).toBe("Raw XML");
    expect(summary).toMatchObject({
      kind: "Response",
      issuer: "https://idp.example.com/metadata",
      nameId: "zoe@example.com",
      nameIdFormat: "emailAddress",
      audiences: ["https://app.example.com/saml/metadata"],
      acsUrl: "https://app.example.com/saml/acs",
      notBefore: now / 1000 - 120,
      notOnOrAfter: now / 1000 + 300,
      status: "Success",
      signed: ["Assertion"],
      encrypted: false,
      inResponseTo: "_req7a90",
    });
    expect(summary.attributes).toEqual([
      { name: "email", friendlyName: undefined, values: ["zoe@example.com"] },
      { name: "urn:oid:2.16.840.1.113730.3.1.241", friendlyName: "displayName", values: ["Zoë Example"] },
      { name: "groups", friendlyName: undefined, values: ["engineering", "on-call"] },
    ]);
  });

  it("accepts Base64, wrapped Base64, form bodies and redirect URLs", async () => {
    const b64 = textToBase64(xml);
    expect((await summaryOf(b64)).encoding).toBe("Base64");
    expect((await summaryOf(b64.replace(/.{76}/g, "$&\r\n"))).summary.nameId).toBe("zoe@example.com");
    expect((await summaryOf(`SAMLResponse=${encodeURIComponent(b64)}&RelayState=x`)).summary.nameId).toBe("zoe@example.com");
    const deflated = encodeURIComponent(deflateRawSync(Buffer.from(xml)).toString("base64"));
    const viaUrl = await summaryOf(`https://app.example.com/acs?SAMLResponse=${deflated}&RelayState=x`);
    expect(viaUrl.encoding).toBe("Base64 + DEFLATE");
    expect(viaUrl.summary.issuer).toBe("https://idp.example.com/metadata");
  });

  it("reads other prefixes, AuthnRequest and failures", async () => {
    const renamed = xml.replace(/saml:/g, "saml2:").replace(/xmlns:saml=/, "xmlns:saml2=");
    expect((await summaryOf(renamed)).summary.nameId).toBe("zoe@example.com");
    const request = await summaryOf('<AuthnRequest xmlns="urn:oasis:names:tc:SAML:2.0:protocol" AssertionConsumerServiceURL="https://sp/acs"><Issuer>sp</Issuer></AuthnRequest>');
    expect(request.summary).toMatchObject({ kind: "AuthnRequest", issuer: "sp", acsUrl: "https://sp/acs", attributes: [] });
    const failed = await summaryOf('<Response><Status><StatusCode Value="a:b:Responder"><StatusCode Value="a:b:AuthnFailed"/></StatusCode></Status></Response>');
    expect(failed.summary.status).toBe("Responder / AuthnFailed");
  });

  it("rejects junk, broken XML and DOCTYPE", async () => {
    expect(await decodeSaml(" ")).toBeNull();
    for (const bad of ["hello world!", "aGVsbG8=", "SAMLResponse=%E0%A4%A"]) expect(await decodeSaml(bad)).toMatchObject({ ok: false });
    expect(await decodeSaml(xml.slice(0, 900))).toMatchObject({ ok: false, error: expect.stringMatching(/well formed/) });
    expect(await decodeSaml('<!DOCTYPE x [<!ENTITY a "b">]><x>&a;</x>')).toMatchObject({ ok: false, error: expect.stringMatching(/DOCTYPE/) });
  });

  it("pretty-prints to equivalent XML", async () => {
    const { document } = await summaryOf('<a x="1 &amp; &quot;2&quot;"><b>t &lt; u</b><c/><!--n--></a>');
    expect(formatXml(document.documentElement)).toBe('<a x="1 &amp; &quot;2&quot;">\n  <b>t &lt; u</b>\n  <c/>\n  <!--n-->\n</a>');
  });
});
