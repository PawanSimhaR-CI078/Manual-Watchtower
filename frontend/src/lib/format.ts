export function fmtDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  const s = Math.trunc(seconds);
  const sign = s < 0 ? "-" : "";
  let a = Math.abs(s);
  const h = Math.floor(a / 3600);
  a -= h * 3600;
  const m = Math.floor(a / 60);
  const sec = a - m * 60;
  const parts: string[] = [];
  if (h) parts.push(`${h}h`);
  if (m || h) parts.push(h ? `${String(m).padStart(2, "0")}m` : `${m}m`);
  parts.push(h || m ? `${String(sec).padStart(2, "0")}s` : `${sec}s`);
  return sign + parts.join(" ");
}

export function fmtMoney(minor: number | null | undefined, currency = "INR"): string {
  if (minor === null || minor === undefined) return "—";
  const neg = minor < 0;
  const a = Math.abs(Math.trunc(minor));
  const whole = Math.floor(a / 100).toLocaleString("en-IN");
  const frac = String(a % 100).padStart(2, "0");
  const symbol = currency === "INR" ? "₹" : currency === "USD" ? "$" : currency === "EUR" ? "€" : `${currency} `;
  return `${neg ? "-" : ""}${symbol}${whole}.${frac}`;
}

export function parseMoneyToMinor(text: string): number {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error("Enter a positive amount with up to 2 decimals");
  const [whole, frac = ""] = t.split(".");
  return parseInt(whole, 10) * 100 + parseInt((frac + "00").slice(0, 2), 10);
}

export function hmsToSeconds(value: string): number | null {
  const t = value.trim();
  if (!t) return null;
  const m = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(t);
  if (!m) throw new Error("Use HH:MM:SS");
  return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10);
}

export function secondsToHms(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "";
  const a = Math.abs(Math.trunc(seconds));
  const h = Math.floor(a / 3600);
  const m = Math.floor((a % 3600) / 60);
  const s = a % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function monthKey(anchor: string): string {
  return anchor.slice(0, 7);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
