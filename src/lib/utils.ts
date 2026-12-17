import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import * as XLSX from "xlsx"
import type Nomination from "@/dataTypes/nomination"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export interface ExcelSheetInput {
  name: string;
  rows: Record<string, unknown>[];
}

const sanitizeWorksheetName = (rawName: string, usedNames: Set<string>): string => {
  const cleaned = (rawName || "Sheet")
    .replace(/[:\\/?*[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim() || "Sheet";

  let candidate = cleaned.slice(0, 31);
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = ` (${suffix})`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
};

export function exportWorkbookXlsx(sheets: ExcelSheetInput[], filename = "export.xlsx") {
  const nonEmptySheets = sheets.filter((sheet) => sheet.rows.length > 0);
  if (nonEmptySheets.length === 0) return;

  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const sheet of nonEmptySheets) {
    const worksheet = XLSX.utils.json_to_sheet(sheet.rows);
    const sheetName = sanitizeWorksheetName(sheet.name, usedNames);
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  }

  const normalizedName = filename.toLowerCase().endsWith(".xlsx")
    ? filename
    : `${filename}.xlsx`;
  XLSX.writeFile(workbook, normalizedName);
}

export function exportToCsv(data: Record<string, unknown>[], filename = "table-export.csv") {
  if (!data || data.length === 0) return;
  const headers = Object.keys(data[0]);
  const rows = data.map((row) =>
    headers
      .map((key) => {
        const val = row[key];
        if (val == null) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      })
      .join(",")
  );
  const csvContent = [headers.join(","), ...rows].join("\n");
  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Safely parse any date value (YYYY-MM-DD, DD-MM-YYYY, MM/DD/YYYY, ISO, or Date)
 * into a valid local Date object without timezone shifting.
 */
export function parseDate(val?: string | number | Date | null): Date | undefined {
  if (!val) return undefined;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? undefined : val;
  }
  if (typeof val === "number") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? undefined : d;
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return undefined;

    // YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
    const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) {
      const year = parseInt(ymdMatch[1], 10);
      const month = parseInt(ymdMatch[2], 10) - 1;
      const day = parseInt(ymdMatch[3], 10);
      const d = new Date(year, month, day);
      return isNaN(d.getTime()) ? undefined : d;
    }

    // DD-MM-YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})-(\d{1,2})-(\d{4})/);
    if (dmyMatch) {
      const day = parseInt(dmyMatch[1], 10);
      const month = parseInt(dmyMatch[2], 10) - 1;
      const year = parseInt(dmyMatch[3], 10);
      const d = new Date(year, month, day);
      return isNaN(d.getTime()) ? undefined : d;
    }

    // MM/DD/YYYY
    const mdyMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (mdyMatch) {
      const month = parseInt(mdyMatch[1], 10) - 1;
      const day = parseInt(mdyMatch[2], 10);
      const year = parseInt(mdyMatch[3], 10);
      const d = new Date(year, month, day);
      return isNaN(d.getTime()) ? undefined : d;
    }

    const parsed = new Date(trimmed);
    return isNaN(parsed.getTime()) ? undefined : parsed;
  }
  return undefined;
}

/**
 * Format any date value into DD-MM-YYYY string (e.g., 05-01-2026, 20-10-2026, 31-12-2026).
 */
export function formatDateDDMMYYYY(val?: string | number | Date | null): string {
  if (!val) return "";
  const d = parseDate(val);
  if (!d) {
    if (typeof val === "string") return val;
    return "";
  }
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Format a Date object to YYYY-MM-DD ISO representation without timezone shift.
 */
export function formatToISO(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${year}-${month}-${day}`;
}

const NOMINATIONS_STORAGE_KEY = "easyapprove_nominations_v2";

export function readStoredNominations(): Nomination[] {
  try {
    const raw = localStorage.getItem(NOMINATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Nomination[]) : [];
  } catch {
    return [];
  }
}

export function writeStoredNominations(list: Nomination[]): void {
  try {
    localStorage.setItem(NOMINATIONS_STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("easyapprove_nominations_updated"));
  } catch {
    // Ignore storage failures
  }
}

export function parseDayTimestamp(value: string): number | null {
  const datePart = value.trim().split(/\s+/)[0] || "";
  const parsed = parseDate(datePart);
  if (!parsed) return null;
  parsed.setHours(0, 0, 0, 0);
  return parsed.getTime();
}

export function validateDateRangeOrder(
  startVal: string,
  endVal: string
): string {
  if (!startVal || !endVal) return "";
  const startTime = parseDayTimestamp(startVal);
  const endTime = parseDayTimestamp(endVal);
  if (startTime !== null && endTime !== null && endTime < startTime) {
    return "End Date cannot be earlier than Start Date.";
  }
  return "";
}

/**
 * Derives uppercase initials (up to 2 characters) from a user's display name.
 */
export function getNameInitials(
  name?: string | null,
  fallback = "U"
): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return fallback;
  const initials = trimmed
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");
  return initials || fallback;
}

