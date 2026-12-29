export type JsonToken = { kind: "key" | "string" | "number" | "literal" | "punctuation"; text: string };

/**
 * Re-indents JSON from its source text. Going through JSON.parse and back
 * would silently round large integers, which is no good in a debugger.
 * The input must already be valid JSON.
 */
export function formatJson(source: string): JsonToken[] {
  const raw = source.match(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g) ?? [];
  const out: JsonToken[] = [];
  const punctuation = (text: string) => out.push({ kind: "punctuation", text });
  let depth = 0;
  const newline = () => "\n" + "  ".repeat(depth);

  raw.forEach((text, i) => {
    if (text === "{" || text === "[") {
      const empty = raw[i + 1] === (text === "{" ? "}" : "]");
      if (!empty) depth++;
      punctuation(empty ? text : text + newline());
    } else if (text === "}" || text === "]") {
      const empty = raw[i - 1] === (text === "}" ? "{" : "[");
      if (!empty) depth--;
      punctuation(empty ? text : newline() + text);
    } else if (text === ",") punctuation("," + newline());
    else if (text === ":") punctuation(": ");
    else if (text[0] === '"') out.push({ kind: raw[i + 1] === ":" ? "key" : "string", text });
    else out.push({ kind: /^[-\d]/.test(text) ? "number" : "literal", text });
  });
  return out;
}

export const jsonToString = (tokens: JsonToken[]) => tokens.map((t) => t.text).join("");
