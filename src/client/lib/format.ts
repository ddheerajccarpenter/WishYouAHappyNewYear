const pluralRules = new Intl.PluralRules("en-US");
const numberFormatter = new Intl.NumberFormat("en-US");

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "0";
  return numberFormatter.format(value);
}

export function formatCount(
  count: number | null | undefined,
  singular: string,
  plural: string,
): string {
  const safe = typeof count === "number" && Number.isFinite(count) ? count : 0;
  const form = pluralRules.select(safe);
  return `${numberFormatter.format(safe)} ${form === "one" ? singular : plural}`;
}

export function formatPluralWord(
  count: number | null | undefined,
  singular: string,
  plural: string,
): string {
  const safe = typeof count === "number" && Number.isFinite(count) ? count : 0;
  return pluralRules.select(safe) === "one" ? singular : plural;
}

export function formatTimestamp(isoOrMs: string | number | null | undefined): string {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === "") return "—";
  const date = new Date(isoOrMs);
  if (Number.isNaN(date.getTime()) || date.getTime() === 0) return "—";
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDate(isoOrMs: string | number | null | undefined): string {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === "") return "—";
  const date = new Date(isoOrMs);
  if (Number.isNaN(date.getTime()) || date.getTime() === 0) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}
