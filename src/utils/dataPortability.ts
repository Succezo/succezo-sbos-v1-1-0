export interface CsvColumnDef<T = any> {
  key: string;
  label?: string;
  header?: string;
  getValue?: (row: T) => unknown;
  accessor?: (row: T) => unknown;
}

export function escapeCsvCell(val: unknown): string {
  if (val === undefined || val === null) return '""';
  const raw = Array.isArray(val)
    ? val.join('; ')
    : typeof val === 'object'
    ? JSON.stringify(val)
    : String(val);
  const clean = raw.replace(/\r\n/g, '\n').replace(/"/g, '""');
  return `"${clean}"`;
}

export function triggerBlobDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToCsv<T>(filename: string, columns: CsvColumnDef<T>[], rows: T[]): number;
export function exportToCsv<T>(filename: string, rows: T[], columns: CsvColumnDef<T>[]): number;
export function exportToCsv<T>(
  filename: string,
  arg1: CsvColumnDef<T>[] | T[],
  arg2: T[] | CsvColumnDef<T>[]
): number {
  const isColumnList = (arr: unknown[]): boolean =>
    arr.length > 0 &&
    arr.every(
      (c) =>
        Boolean(c) &&
        typeof c === 'object' &&
        typeof (c as any).key === 'string' &&
        (typeof (c as any).getValue === 'function' ||
          typeof (c as any).accessor === 'function' ||
          typeof (c as any).header === 'string' ||
          typeof (c as any).label === 'string')
    );

  const firstIsCols = isColumnList(arg1 as unknown[]);
  const columns = (firstIsCols ? arg1 : arg2) as CsvColumnDef<T>[];
  const rows = (firstIsCols ? arg2 : arg1) as T[];

  if (!rows || rows.length === 0 || !columns || columns.length === 0) return 0;
  const headerLine = columns.map((col) => escapeCsvCell(col.label ?? col.header ?? col.key)).join(',');
  const dataLines = rows.map((row) =>
    columns
      .map((col) => {
        const val =
          typeof col.getValue === 'function'
            ? col.getValue(row)
            : typeof col.accessor === 'function'
            ? col.accessor(row)
            : (row as any)?.[col.key];
        return escapeCsvCell(val);
      })
      .join(',')
  );
  const csvContent = '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
  const stampedName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  triggerBlobDownload(stampedName, csvContent, 'text/csv;charset=utf-8;');
  return rows.length;
}

export function exportToJson(filename: string, data: unknown): number {
  const rows = Array.isArray(data) ? data : [data];
  const jsonString = JSON.stringify(data, null, 2);
  const stampedName = filename.endsWith('.json') ? filename : `${filename}.json`;
  triggerBlobDownload(stampedName, jsonString, 'application/json;charset=utf-8;');
  return rows.length;
}

export function parseCsvRecords(csvText: string): Record<string, string>[] {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const rawHeaders = rows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const rowVals = rows[r];
    if (rowVals.every((v) => v === '')) continue;
    const obj: Record<string, string> = {};
    rawHeaders.forEach((header, idx) => {
      if (header) {
        obj[header] = rowVals[idx] !== undefined ? rowVals[idx] : '';
      }
    });
    records.push(obj);
  }

  return records;
}

export async function readImportFile(file: File): Promise<{
  format: 'json' | 'csv';
  records: Record<string, any>[];
}> {
  const text = await file.text();
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  const isJsonFile =
    file.name.toLowerCase().endsWith('.json') ||
    trimmed.startsWith('[') ||
    trimmed.startsWith('{');

  if (isJsonFile) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.records)
      ? parsed.records
      : Array.isArray(parsed.items)
      ? parsed.items
      : Array.isArray(parsed.data)
      ? parsed.data
      : [parsed];
    return {
      format: 'json',
      records: list.filter((item: unknown): item is Record<string, any> =>
        Boolean(item && typeof item === 'object')
      ),
    };
  }

  const records = parseCsvRecords(trimmed);
  if (records.length === 0) {
    throw new Error('No data rows detected in CSV file.');
  }
  return { format: 'csv', records };
}

function normalizeLookupKey(k: string): string {
  return k.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function pickField(record: Record<string, any>, aliases: string[]): any {
  for (const alias of aliases) {
    if (record[alias] !== undefined && record[alias] !== '') {
      return record[alias];
    }
  }
  const normalizedMap = new Map<string, any>();
  for (const [k, v] of Object.entries(record)) {
    normalizedMap.set(normalizeLookupKey(k), v);
  }
  for (const alias of aliases) {
    const val = normalizedMap.get(normalizeLookupKey(alias));
    if (val !== undefined && val !== '') return val;
  }
  return undefined;
}

export function pickString(record: Record<string, any>, aliases: string[], fallback = ''): string {
  const val = pickField(record, aliases);
  if (val === undefined || val === null) return fallback;
  return String(val).trim();
}

export function pickNumber(record: Record<string, any>, aliases: string[], fallback = 0): number {
  const val = pickField(record, aliases);
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return Number.isFinite(val) ? val : fallback;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : fallback;
}

export function pickBoolean(record: Record<string, any>, aliases: string[], fallback = false): boolean {
  const val = pickField(record, aliases);
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  const str = String(val).trim().toLowerCase();
  if (['true', '1', 'yes', 'active', 'enabled'].includes(str)) return true;
  if (['false', '0', 'no', 'inactive', 'disabled', 'paused'].includes(str)) return false;
  return fallback;
}

export function pickList(record: Record<string, any>, aliases: string[], fallback: string[] = []): string[] {
  const val = pickField(record, aliases);
  if (val === undefined || val === null || val === '') return fallback;
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  return String(val)
    .split(/[;|,]/)
    .map((s) => s.trim())
    .filter(Boolean);
}
