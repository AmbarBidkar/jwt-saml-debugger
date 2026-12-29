"use client";

import { useState } from "react";
import { visibleChildren } from "@/lib/saml";

function Tag({ el, end }: { el: Element; end: string }) {
  return (
    <>
      <span className="text-dim">&lt;</span>
      <span className="font-medium text-body">{el.tagName}</span>
      {[...el.attributes].map((a) => (
        <span key={a.name}>
          {" "}
          <span className="text-head">{a.name}</span>
          <span className="text-dim">=&quot;</span>
          <span className="text-accent">{a.value}</span>
          <span className="text-dim">&quot;</span>
        </span>
      ))}
      <span className="text-dim">{end}</span>
    </>
  );
}

const Closing = ({ name }: { name: string }) => <span className="text-dim">&lt;/{name}&gt;</span>;

function XmlNode({ node }: { node: Node }) {
  const [open, setOpen] = useState(true);
  if (node.nodeType === 8) return <div className="pl-5 text-dim">&lt;!--{node.textContent}--&gt;</div>;
  if (node.nodeType !== 1) return <div className="pl-5">{node.textContent?.trim()}</div>;

  const el = node as Element;
  const children = visibleChildren(el);
  if (!children.length) return <div className="pl-5"><Tag el={el} end="/>" /></div>;
  if (children.every((c) => c.nodeType === 3 || c.nodeType === 4)) {
    return <div className="pl-5"><Tag el={el} end=">" />{el.textContent?.trim()}<Closing name={el.tagName} /></div>;
  }
  return (
    <div className="relative pl-5">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${el.localName} contents`} className="absolute top-0 left-0 flex size-5 items-center justify-center rounded text-dim hover:text-ink">
        <svg viewBox="0 0 10 10" className={`size-2.5 ${open ? "rotate-90" : ""}`} fill="currentColor" aria-hidden="true"><path d="M2.5 1 8 5 2.5 9z" /></svg>
      </button>
      <Tag el={el} end=">" />
      {open ? <div>{children.map((c, i) => <XmlNode key={i} node={c} />)}</div> : <span className="text-dim">…</span>}
      <Closing name={el.tagName} />
    </div>
  );
}

export function XmlTree({ root }: { root: Element }) {
  return <div className="font-mono text-[0.82rem] leading-6 break-all">{<XmlNode node={root} />}</div>;
}
