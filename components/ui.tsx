"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { Validity } from "@/lib/time";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1600);
  };
  return (
    <button onClick={copy} aria-live="polite" className="rounded-md border border-line px-2.5 py-1 text-sm hover:border-accent">
      {{ idle: label, copied: "Copied", failed: "Copy blocked" }[state]}
    </button>
  );
}

export function Button({ children, onClick, primary }: { children: ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} className={`rounded-md border px-3 py-1.5 text-sm font-medium ${primary ? "border-accent bg-accent text-on-accent" : "border-line bg-panel hover:border-accent"}`}>
      {children}
    </button>
  );
}

export function Panel({ title, actions, children }: { title: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-line bg-panel">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
        <h2 className="font-semibold">{title}</h2>
        {actions}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Message({ tone, children }: { tone: "bad" | "note"; children: ReactNode }) {
  return (
    <p role={tone === "bad" ? "alert" : undefined} className={`rounded-lg border px-3 py-2 text-sm ${tone === "bad" ? "border-bad text-bad" : "border-sign text-ink"}`}>
      {children}
    </p>
  );
}

export function ValidityPill({ validity }: { validity: Validity }) {
  const tone = { valid: "border-good text-good", expired: "border-bad text-bad", "not-yet": "border-sign text-sign", unbounded: "border-line text-dim" }[validity.state];
  return <span className={`rounded-md border px-2 py-0.5 text-sm font-medium tabular-nums ${tone}`}>{validity.text}</span>;
}

const subscribe = (notify: () => void) => {
  const id = setInterval(notify, 1000);
  return () => clearInterval(id);
};

/** Current time in whole seconds, ticking. Null while rendering on the server. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / 1000), () => null);
}
