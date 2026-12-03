function toFiniteNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

export function formatNumber(value: number | string | null | undefined): string {
  const number = toFiniteNumber(value);
  if (number === null) return "—";
  return new Intl.NumberFormat("en-US").format(number);
}

export function formatMoney(value: number | string | null | undefined): string {
  const number = toFiniteNumber(value);
  if (number === null) return "—";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number);
}

export function formatCompact(value: number | string | null | undefined): string {
  const number = toFiniteNumber(value);
  if (number === null) return "—";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(number);
}

export function formatPct(value: number | string | null | undefined): string {
  const number = toFiniteNumber(value);
  if (number === null) return "—";
  return `${number.toFixed(2)}%`;
}

export function formatSeconds(value: number | string | null | undefined): string {
  const number = toFiniteNumber(value);
  if (number === null) return "—";
  return `${number.toFixed(2)}s`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function titleCase(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}
