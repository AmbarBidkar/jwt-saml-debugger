"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { JwtPanel } from "./JwtPanel";
import { SamlPanel } from "./SamlPanel";

const TABS = [
  { id: "jwt", label: "JWT", Panel: JwtPanel },
  { id: "saml", label: "SAML", Panel: SamlPanel },
] as const;

export function Debugger() {
  const [active, setActive] = useState<(typeof TABS)[number]["id"]>("jwt");
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // Only the tab name goes in the URL, never what was pasted.
  useEffect(() => {
    if (location.hash === "#saml") setActive("saml");
  }, []);

  const select = (i: number) => {
    const tab = TABS[(i + TABS.length) % TABS.length]!;
    setActive(tab.id);
    history.replaceState(null, "", `#${tab.id}`);
    buttons.current[TABS.indexOf(tab)]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent, i: number) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select(to);
  };

  return (
    <div className="grid gap-5">
      <div role="tablist" aria-label="Format" className="flex gap-6 border-b border-line">
        {TABS.map(({ id, label }, i) => (
          <button
            key={id}
            ref={(el) => { buttons.current[i] = el; }}
            role="tab"
            id={`tab-${id}`}
            aria-controls={`panel-${id}`}
            aria-selected={active === id}
            tabIndex={active === id ? 0 : -1}
            onClick={() => select(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`-mb-px border-b-2 px-1 pb-2.5 text-lg font-medium ${active === id ? "border-accent" : "border-transparent text-dim hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {TABS.map(({ id, Panel }) => (
        // Both stay mounted, so switching tabs keeps what you pasted.
        <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={active !== id}>
          <Panel />
        </div>
      ))}
    </div>
  );
}
