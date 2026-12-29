"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { textToBase64 } from "@/lib/encoding";
import { decodeSaml, formatXml, sampleSamlXml } from "@/lib/saml";
import type { DecodedSaml, SamlSummary } from "@/lib/saml";
import { formatDate, getValidity } from "@/lib/time";
import { Button, CopyButton, Message, Panel, ValidityPill, useNow } from "./ui";
import { XmlTree } from "./XmlTree";

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  if (children === undefined || children === "") return null;
  return (
    <div className="grid gap-x-4 sm:grid-cols-[8rem_1fr]">
      <dt className="text-sm text-dim sm:pt-0.5">{label}</dt>
      <dd className="min-w-0 break-words">
        {children}
        {hint && <span className="block text-sm text-dim">{hint}</span>}
      </dd>
    </div>
  );
}

function Summary({ summary: s, encoding }: { summary: SamlSummary; encoding: string }) {
  const now = useNow();
  const bounded = s.notBefore !== undefined || s.notOnOrAfter !== undefined;
  return (
    <Panel title={s.kind} actions={bounded && now !== null && <ValidityPill validity={getValidity(now, s.notBefore, s.notOnOrAfter)} />}>
      <dl className="grid gap-3.5">
        <Row label="Status" hint={s.statusMessage}>{s.status}</Row>
        <Row label="Issuer">{s.issuer}</Row>
        <Row label="NameID" hint={s.nameIdFormat && `Format: ${s.nameIdFormat}`}>{s.nameId}</Row>
        <Row label="Audience">{s.audiences.join(", ")}</Row>
        <Row label="ACS URL">{s.acsUrl}</Row>
        <Row label="NotBefore">{s.notBefore && formatDate(s.notBefore)}</Row>
        <Row label="NotOnOrAfter">{s.notOnOrAfter && formatDate(s.notOnOrAfter)}</Row>
        <Row label="Issued">{s.issuedAt && formatDate(s.issuedAt)}</Row>
        <Row label="InResponseTo">{s.inResponseTo}</Row>
        <Row label="SessionIndex">{s.sessionIndex}</Row>
        <Row label="Signature" hint={s.signed.length ? "Present, but not verified here" : undefined}>
          {s.signed.length ? `On the ${s.signed.join(" and the ")}` : "None found"}
        </Row>
        <Row label="Input">{encoding}</Row>
      </dl>
    </Panel>
  );
}

export function SamlPanel() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<DecodedSaml | null>(null);

  useEffect(() => {
    let stale = false;
    decodeSaml(input).then((r) => {
      if (!stale) setResult(r);
    });
    return () => {
      stale = true;
    };
  }, [input]);

  const doc = result?.ok ? result.document : null;
  const pretty = useMemo(() => (doc ? formatXml(doc.documentElement) : ""), [doc]);

  return (
    <div className="grid gap-5">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid min-w-0 gap-3">
          <textarea
            aria-label="SAML XML or Base64"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Paste a SAMLResponse, a redirect URL or raw XML"
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            className="h-56 w-full resize-y rounded-lg border border-line bg-page p-4 font-mono text-sm leading-6 break-all outline-none placeholder:text-dim focus:border-accent"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button primary onClick={() => setInput(textToBase64(sampleSamlXml()))}>Load sample SAML</Button>
            <Button onClick={() => setInput(sampleSamlXml())}>Load it as XML</Button>
            {input && <Button onClick={() => setInput("")}>Clear</Button>}
          </div>
          {result && !result.ok && <Message tone="bad">{result.error}</Message>}
          {result?.ok && result.summary.encrypted && <Message tone="note">The assertion is encrypted, so its subject and attributes cannot be read without the service provider&rsquo;s private key.</Message>}
          {result?.ok && result.summary.attributes.length > 0 && (
            <Panel title="Attributes">
              <dl className="grid gap-3.5">
                {result.summary.attributes.map((a, i) => (
                  <Row key={i} label={a.friendlyName ?? a.name} hint={a.friendlyName && a.name}>{a.values.join(", ") || "(empty)"}</Row>
                ))}
              </dl>
            </Panel>
          )}
        </div>
        {result?.ok ? (
          <Summary summary={result.summary} encoding={result.encoding} />
        ) : (
          !result && <p className="rounded-xl border border-dashed border-line p-8 text-center text-dim">The issuer, subject, validity window and attributes show up here.</p>
        )}
      </div>
      {doc && (
        <Panel title="XML" actions={<CopyButton label="Copy XML" text={pretty} />}>
          <XmlTree key={pretty} root={doc.documentElement} />
          <p className="mt-4 text-sm text-dim">Re-indented for reading. The changed whitespace breaks any signature, so use the original for testing.</p>
        </Panel>
      )}
    </div>
  );
}
