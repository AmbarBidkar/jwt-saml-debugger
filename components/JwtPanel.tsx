"use client";

import { Fragment, useMemo, useState } from "react";
import { formatJson, jsonToString } from "@/lib/json";
import type { JsonToken } from "@/lib/json";
import { CLAIMS, decodeJwt, numericDate, sampleJwt } from "@/lib/jwt";
import type { JwtPart } from "@/lib/jwt";
import { formatDate, getValidity } from "@/lib/time";
import { Button, CopyButton, Message, Panel, ValidityPill, useNow } from "./ui";

const PART_COLORS = ["text-head", "text-body", "text-sign"];
const TOKEN_COLORS: Record<JsonToken["kind"], string> = {
  key: "font-medium",
  string: "text-accent",
  number: "text-body",
  literal: "text-head",
  punctuation: "text-dim",
};

/** A real textarea with transparent text, over a colored copy of the same text. */
function TokenInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const shared = "col-start-1 row-start-1 min-h-56 w-full p-4 font-mono text-sm leading-6 break-all whitespace-pre-wrap";
  return (
    <div className="grid rounded-lg border border-line bg-page focus-within:border-accent">
      <div aria-hidden="true" className={`${shared} pointer-events-none`}>
        {value.split(".").map((part, i) => (
          <Fragment key={i}>
            {i > 0 && <span className="text-dim">.</span>}
            <span className={PART_COLORS[i]}>{part}</span>
          </Fragment>
        ))}
        {/* Keeps the height right when the text ends in a newline. */}
        {"\u200b"}
      </div>
      <textarea
        aria-label="Encoded JWT"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Paste a JWT, with or without “Bearer”"
        spellCheck={false}
        autoCapitalize="none"
        autoComplete="off"
        className={`${shared} resize-none overflow-hidden bg-transparent text-transparent caret-ink outline-none placeholder:text-dim`}
      />
    </div>
  );
}

function JsonPart({ title, color, part }: { title: string; color: string; part: JwtPart }) {
  const tokens = useMemo(() => (part.json === undefined ? null : formatJson(part.json)), [part.json]);
  return (
    <Panel title={<span className={color}>{title}</span>} actions={tokens && <CopyButton label="Copy JSON" text={jsonToString(tokens)} />}>
      {part.error && <Message tone="bad">{part.error}</Message>}
      {tokens && (
        <pre className="overflow-x-auto font-mono text-sm leading-6">
          {tokens.map((t, i) => <span key={i} className={TOKEN_COLORS[t.kind]}>{t.text}</span>)}
        </pre>
      )}
    </Panel>
  );
}

const show = (value: unknown) => (typeof value === "string" ? value : Array.isArray(value) && value.every((v) => typeof v !== "object") ? value.join(", ") : JSON.stringify(value));

export function JwtPanel() {
  const [input, setInput] = useState("");
  const now = useNow();
  const jwt = useMemo(() => decodeJwt(input), [input]);
  const claims = jwt?.payload.value;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <div className="grid min-w-0 gap-3">
        <TokenInput value={input} onChange={setInput} />
        <div className="flex flex-wrap items-center gap-2">
          <Button primary onClick={() => setInput(sampleJwt())}>Load sample JWT</Button>
          {input && <Button onClick={() => setInput("")}>Clear</Button>}
        </div>
        {jwt?.error && <Message tone="bad">{jwt.error}</Message>}
        {jwt?.notes.map((note) => <Message key={note} tone="note">{note}</Message>)}
        {jwt?.signature && (
          <Panel title={<span className="text-sign">Signature</span>} actions={<CopyButton label="Copy" text={jwt.signature} />}>
            <p className="font-mono text-sm break-all">{jwt.signature}</p>
            <p className="mt-2 text-sm text-dim">Not verified. Checking it needs the issuer&rsquo;s key, which your server should do on every request.</p>
          </Panel>
        )}
      </div>

      <div className="grid min-w-0 gap-5">
        {!jwt && <p className="rounded-xl border border-dashed border-line p-8 text-center text-dim">The decoded header, claims and expiry show up here.</p>}
        {claims && (
          <Panel title="Claims" actions={now !== null && <ValidityPill validity={getValidity(now, numericDate(claims.nbf), numericDate(claims.exp))} />}>
            <dl className="grid gap-4">
              {Object.entries(claims).map(([name, value]) => {
                const seconds = ["exp", "nbf", "iat", "auth_time"].includes(name) ? numericDate(value) : undefined;
                return (
                  <div key={name} className="grid gap-x-4 sm:grid-cols-[7rem_1fr]">
                    <dt className="font-mono text-sm font-medium text-body">{name}</dt>
                    <dd className="min-w-0">
                      <span className="break-words">{seconds === undefined || now === null ? show(value) : formatDate(seconds)}</span>
                      {Object.hasOwn(CLAIMS, name) && <span className="block text-sm text-dim">{CLAIMS[name]}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </Panel>
        )}
        {(jwt?.header.json !== undefined || jwt?.header.error) && <JsonPart title="Header" color="text-head" part={jwt.header} />}
        {(jwt?.payload.json !== undefined || jwt?.payload.error) && <JsonPart title="Payload" color="text-body" part={jwt.payload} />}
      </div>
    </div>
  );
}
