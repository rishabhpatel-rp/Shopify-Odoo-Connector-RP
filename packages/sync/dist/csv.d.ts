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
/** Serialize rows to a CSV string. */
export declare function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string;
/** Convenience: serialize an array of flat objects. */
export declare function objectsToCsv(rows: readonly Record<string, CsvCell>[], columns?: readonly string[]): string;
//# sourceMappingURL=csv.d.ts.map