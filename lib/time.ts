/** "2d 4h", "1h 3m", "12m 5s", "9s": the two largest units. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(Math.abs(seconds)));
  const parts = [
    [Math.floor(s / 86400), "d"],
    [Math.floor((s % 86400) / 3600), "h"],
    [Math.floor((s % 3600) / 60), "m"],
    [s % 60, "s"],
  ] as const;
  const first = parts.findIndex(([n]) => n > 0);
  if (first === -1) return "0s";
  return parts.slice(first, first + 2).filter(([n]) => n > 0).map(([n, unit]) => `${n}${unit}`).join(" ");
}

export type Validity = { state: "valid" | "expired" | "not-yet" | "unbounded"; text: string };

/** All arguments in seconds since the epoch. */
export function getValidity(now: number, notBefore?: number, expires?: number): Validity {
  if (expires !== undefined && now >= expires) return { state: "expired", text: `Expired ${formatDuration(now - expires)} ago` };
  if (notBefore !== undefined && now < notBefore) return { state: "not-yet", text: `Valid in ${formatDuration(notBefore - now)}` };
  if (expires === undefined) return { state: "unbounded", text: "No expiry set" };
  return { state: "valid", text: `Expires in ${formatDuration(expires - now)}` };
}

export function formatDate(seconds: number): string {
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "long" }).format(date);
}
