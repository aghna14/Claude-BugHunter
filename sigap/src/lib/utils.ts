import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceToNow } from "date-fns";
import { id as localeId } from "date-fns/locale";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(value?: Date | string | null, pattern = "d MMM yyyy") {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return format(d, pattern, { locale: localeId });
}

export function formatDateTime(value?: Date | string | null) {
  return formatDate(value, "d MMM yyyy • HH:mm");
}

export function fromNow(value?: Date | string | null) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  return formatDistanceToNow(d, { addSuffix: true, locale: localeId });
}

export function daysUntil(value?: Date | string | null) {
  if (!value) return 0;
  const d = typeof value === "string" ? new Date(value) : value;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

export function initials(name: string) {
  return name
    .replace(/^(Dinas|Badan|Sekretariat|Rumah Sakit|Kecamatan|Satuan|Inspektorat)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function numberId(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function percent(part: number, total: number) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function truncate(value: string, length = 120) {
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

export function firstName(name: string) {
  return name.split(" ")[0];
}

export function randomCode(prefix: string) {
  const n = Math.floor(Math.random() * 900000) + 100000;
  return `${prefix}-${new Date().getFullYear()}-${n}`;
}