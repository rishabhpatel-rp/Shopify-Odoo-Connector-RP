/**
 * RFC 4180 CSV serialization for reports (Phase 8 X5).
 * - CRLF line endings per RFC 4180 (readers accept LF too).
 * - Cells containing `"`, `,`, `\r`, `\n` are quoted; embedded `"` doubled.
 * - **Formula-injection defense:** string cells starting with `=`, `+`, `-`, `@`, tab, CR
 *   are prefixed with `'` so spreadsheet apps treat them as text (OWASP CSV injection).
 * - `null`/`undefined` → empty cell; `Date` → ISO-8601; objects → JSON.
 */

export type CsvCell = string | number | boolean | null | undefined | Date;

export interface CsvColumn<T> {
  /** header label */
  header: string;
  /** value extractor */
  value: (row: T) => CsvCell;
}

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

function escapeCell(raw: CsvCell): string {
  if (raw === null || raw === undefined) return "";
  let s: string;
  if (raw instanceof Date) s = raw.toISOString();
  else if (typeof raw === "number") return Number.isFinite(raw) ? String(raw) : "";
  else if (typeof raw === "boolean") s = raw ? "true" : "false";
  else s = String(raw);

  // CSV/formula injection defense for string cells.
  if (typeof raw === "string" && FORMULA_TRIGGER.test(s)) s = `'${s}`;

  if (/["\r\n,]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Serialize rows to a CSV string. */
export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const header = columns.map((c) => escapeCell(c.header)).join(",");
  const body = rows.map((row) => columns.map((c) => escapeCell(c.value(row))).join(","));
  return [header, ...body].join("\r\n") + "\r\n";
}

/** Convenience: serialize an array of flat objects. */
export function objectsToCsv(rows: readonly Record<string, CsvCell>[], columns?: readonly string[]): string {
  const cols = columns ?? [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return toCsv(rows, cols.map((k) => ({ header: k, value: (r: Record<string, CsvCell>) => r[k] })));
}
