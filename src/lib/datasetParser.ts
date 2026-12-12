import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export interface ParsedDatasetResult {
  fileName: string;
  sheetName?: string;
  availableSheets?: string[];
  fileSizeBytes: number;
  headers: string[];
  rows: string[][];
}

export interface SheetSelectionRequired {
  requiresSheetSelection: true;
  fileName: string;
  fileSizeBytes: number;
  sheetNames: string[];
}

export type ParseOutcome =
  | { kind: 'parsed'; data: ParsedDatasetResult }
  | { kind: 'sheet_selection'; selection: SheetSelectionRequired };

const FORBIDDEN_HEADER_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeAndDeduplicateHeaders(rawHeaders: unknown[]): string[] {
  const seenCounts = new Map<string, number>();

  return rawHeaders.map((cell, index) => {
    let base = String(cell ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim();

    if (!base) {
      base = `Column_${index + 1}`;
    }

    if (FORBIDDEN_HEADER_KEYS.has(base.toLowerCase())) {
      base = `col_${base}`;
    }

    const prevCount = seenCounts.get(base) ?? 0;
    seenCounts.set(base, prevCount + 1);

    if (prevCount === 0) {
      return base;
    }
    return `${base}_${prevCount + 1}`;
  });
}

function normalizeGridRows(grid: unknown[][]): { headers: string[]; rows: string[][] } {
  // Find first row that contains at least one non-empty cell
  let headerRowIndex = -1;
  for (let i = 0; i < grid.length; i++) {
    const row = grid[i];
    if (Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) {
    throw new Error('The uploaded file contains no readable rows or headers.');
  }

  const rawHeaderRow = grid[headerRowIndex] ?? [];
  // Determine max width across header and sample rows in case trailing columns lack headers
  let maxCols = rawHeaderRow.length;
  const checkLimit = Math.min(grid.length, headerRowIndex + 200);
  for (let i = headerRowIndex + 1; i < checkLimit; i++) {
    const r = grid[i];
    if (Array.isArray(r) && r.length > maxCols) {
      maxCols = r.length;
    }
  }

  const paddedHeaderRow: unknown[] = [];
  for (let c = 0; c < maxCols; c++) {
    paddedHeaderRow.push(rawHeaderRow[c] ?? '');
  }

  const headers = sanitizeAndDeduplicateHeaders(paddedHeaderRow);
  const colCount = headers.length;
  const rows: string[][] = [];

  for (let i = headerRowIndex + 1; i < grid.length; i++) {
    const rawRow = grid[i];
    if (!Array.isArray(rawRow)) continue;

    let hasContent = false;
    const normalizedRow = new Array<string>(colCount);
    for (let c = 0; c < colCount; c++) {
      const val = c < rawRow.length && rawRow[c] !== null && rawRow[c] !== undefined
        ? String(rawRow[c]).trim()
        : '';
      if (val !== '') hasContent = true;
      normalizedRow[c] = val;
    }

    if (hasContent) {
      rows.push(normalizedRow);
    }
  }

  if (rows.length === 0) {
    throw new Error('The uploaded dataset has headers, but zero non-empty data rows.');
  }

  return { headers, rows };
}

function decodeCsvBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);

  // Strip UTF-8 BOM if present
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }

  // Heuristic: if replacement char appears frequently, decode as windows-1252
  const sampleSlice = text.slice(0, 16384);
  let replacementCount = 0;
  for (let i = 0; i < sampleSlice.length; i++) {
    if (sampleSlice.charCodeAt(i) === 0xfffd) {
      replacementCount++;
    }
  }
  if (replacementCount > 2) {
    text = new TextDecoder('windows-1252', { fatal: false }).decode(bytes);
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
  }

  return text;
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function validateDatasetFile(file: File): void {
  const ext = getFileExtension(file.name);
  if (!['csv', 'xlsx', 'xls'].includes(ext)) {
    throw new Error('Unsupported file format. Please upload a .csv, .xlsx, or .xls file.');
  }
  if (file.size === 0) {
    throw new Error('The uploaded file is empty (0 bytes).');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('File exceeds the 50 MB limit. Please upload a smaller file or sample.');
  }
}

export async function parseDatasetFile(
  file: File,
  selectedSheetName?: string,
): Promise<ParseOutcome> {
  validateDatasetFile(file);
  const ext = getFileExtension(file.name);
  const buffer = await file.arrayBuffer();

  if (ext === 'csv') {
    const csvText = decodeCsvBuffer(buffer);
    if (!csvText.trim()) {
      throw new Error('The CSV file is empty.');
    }

    const parsed = Papa.parse<string[]>(csvText, {
      header: false,
      skipEmptyLines: 'greedy',
      delimitersToGuess: [',', ';', '\t', '|'],
    });

    if (parsed.errors && parsed.errors.length > 0 && (!parsed.data || parsed.data.length === 0)) {
      throw new Error(`Failed to parse CSV: ${parsed.errors[0].message}`);
    }

    const { headers, rows } = normalizeGridRows(parsed.data);
    return {
      kind: 'parsed',
      data: {
        fileName: file.name,
        fileSizeBytes: file.size,
        headers,
        rows,
      },
    };
  }

  // Excel (.xlsx / .xls)
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  } catch {
    throw new Error('Unable to read Excel workbook. The file may be corrupted or password-protected.');
  }

  const sheetNames = workbook.SheetNames ?? [];
  if (sheetNames.length === 0) {
    throw new Error('The Excel workbook contains no worksheets.');
  }

  if (sheetNames.length > 1 && !selectedSheetName) {
    return {
      kind: 'sheet_selection',
      selection: {
        requiresSheetSelection: true,
        fileName: file.name,
        fileSizeBytes: file.size,
        sheetNames,
      },
    };
  }

  const targetSheetName = selectedSheetName && sheetNames.includes(selectedSheetName)
    ? selectedSheetName
    : sheetNames[0];
  const worksheet = workbook.Sheets[targetSheetName];

  if (!worksheet) {
    throw new Error(`Worksheet "${targetSheetName}" could not be loaded.`);
  }

  const grid = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: false,
  });

  const { headers, rows } = normalizeGridRows(grid);
  return {
    kind: 'parsed',
    data: {
      fileName: file.name,
      sheetName: targetSheetName,
      availableSheets: sheetNames,
      fileSizeBytes: file.size,
      headers,
      rows,
    },
  };
}
