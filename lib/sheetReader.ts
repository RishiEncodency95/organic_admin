/*
 * Reads the first sheet of an Excel (.xlsx) file, or a CSV file, into rows of text cells — in the browser, without a
 * library. An .xlsx file is a zip of XML files: the zip's directory gives each file's place, the browser's
 * DecompressionStream inflates it, DOMParser reads the XML. (Old .xls files: save them as .xlsx or CSV first.)
 */

export type Sheet = string[][];

const MAX_ROWS = 6000;

/* ── CSV ── */

export const parseCsv = (raw: string): Sheet => {
  const text = raw.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  // Excel in some regions saves with ";" — and tab-separated text pastes the same way
  const delimiter = [",", ";", "\t"].map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
  const rows: Sheet = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (rows.length >= MAX_ROWS) break;
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
};

/* ── XLSX ── */

const unzip = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end of the zip's central directory: its signature, searched from the end (a comment may follow it)
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("This isn't a valid Excel (.xlsx) file");
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map<string, { method: number; size: number; local: number }>();
  for (let n = 0; n < count && offset + 46 <= bytes.length; n++) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    entries.set(decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)), {
      method: view.getUint16(offset + 10, true),
      size: view.getUint32(offset + 20, true),
      local: view.getUint32(offset + 42, true),
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return async (name: string): Promise<string | null> => {
    const e = entries.get(name);
    if (!e) return null;
    const start = e.local + 30 + view.getUint16(e.local + 26, true) + view.getUint16(e.local + 28, true);
    const data = bytes.slice(start, start + e.size);
    if (e.method === 0) return decoder.decode(data);
    if (e.method !== 8) throw new Error("This Excel file is compressed in a way that can't be read here — save it as CSV");
    if (typeof DecompressionStream === "undefined") throw new Error("This browser can't open Excel files — save the sheet as CSV, or use a newer browser");
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(stream).text();
  };
};

const xml = (text: string) => new DOMParser().parseFromString(text, "application/xml");
const all = (node: Document | Element, tag: string) => Array.from(node.getElementsByTagNameNS("*", tag));
/** "AB12" → 27 */
const columnOf = (ref: string) => {
  const letters = (ref.match(/^[A-Z]+/i)?.[0] || "").toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return Math.max(0, n - 1);
};
/** A number cell as Excel shows it: 9876543210, never "9.87654321E9" */
const numberText = (v: string) => {
  if (!/e/i.test(v)) return v;
  const n = Number(v);
  return Number.isFinite(n) && Number.isInteger(n) ? n.toFixed(0) : v;
};

export const readXlsx = async (bytes: Uint8Array): Promise<Sheet> => {
  const read = unzip(bytes);
  // The first sheet: the workbook's first <sheet>, through its relationship to its file
  let sheetPath = "xl/worksheets/sheet1.xml";
  const [workbook, rels] = await Promise.all([read("xl/workbook.xml"), read("xl/_rels/workbook.xml.rels")]);
  if (workbook && rels) {
    const first = all(xml(workbook), "sheet")[0];
    const rid = first?.getAttribute("r:id") || first?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = all(xml(rels), "Relationship").find((r) => r.getAttribute("Id") === rid)?.getAttribute("Target");
    if (target) sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
  }
  const [sheetXml, stringsXml] = await Promise.all([read(sheetPath), read("xl/sharedStrings.xml")]);
  if (!sheetXml) throw new Error("No sheet found in this Excel file");
  // Each shared string's text runs (not its phonetic guide, <rPh>)
  const shared = stringsXml
    ? all(xml(stringsXml), "si").map((si) =>
        all(si, "t")
          .filter((t) => t.parentElement?.localName !== "rPh")
          .map((t) => t.textContent || "")
          .join("")
      )
    : [];

  const rows: Sheet = [];
  for (const row of all(xml(sheetXml), "row")) {
    const cells: string[] = [];
    let next = 0;
    for (const c of all(row, "c")) {
      const ref = c.getAttribute("r");
      const col = ref ? columnOf(ref) : next;
      next = col + 1;
      const type = c.getAttribute("t");
      const v = all(c, "v")[0]?.textContent || "";
      const value =
        type === "s"
          ? shared[Number(v)] || ""
          : type === "inlineStr"
            ? all(c, "t")
                .map((t) => t.textContent || "")
                .join("")
            : type === "b"
              ? v === "1"
                ? "TRUE"
                : "FALSE"
              : type === "str" || type === "e" || type === "d"
                ? v
                : numberText(v);
      while (cells.length < col) cells.push("");
      cells[col] = value.trim();
    }
    if (cells.some((x) => x !== "")) rows.push(cells);
    if (rows.length >= MAX_ROWS) break;
  }
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array(width - r.length).fill("")]);
};

/** The rows of an uploaded .xlsx or .csv file */
export const readSheet = async (file: File): Promise<Sheet> => {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) return readXlsx(new Uint8Array(await file.arrayBuffer()));
  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") return parseCsv(await file.text());
  if (name.endsWith(".xls")) throw new Error("Old .xls files can't be read here — in Excel, use File → Save As → .xlsx (or CSV)");
  throw new Error("Upload an Excel (.xlsx) or CSV file");
};
