import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import type { Criterion } from './types.js';

export const DEFAULT_ID_PATTERN = '[A-Z][A-Z0-9]*-\\d+';

const REQUIREMENT_EXTENSIONS = new Set(['.md', '.markdown', '.csv']);
// "(manual)" counts only at the end, because prose such as "field (manual) entry" is common.
const MANUAL_MARKER = /\s*(?:\[manual\]|@manual|\(manual\)(?=[.,;]?\s*$))(?=\s|$|[.,;])/i;

export interface LoadResult {
  criteria: Criterion[];
  warnings: string[];
}

/** Read every requirement file under the given paths and return the criteria in file order. */
export function loadRequirements(paths: string | string[], idPattern = DEFAULT_ID_PATTERN, cwd = process.cwd()): LoadResult {
  const files = expandPaths(Array.isArray(paths) ? paths : [paths], cwd);
  const criteria: Criterion[] = [];
  const warnings: string[] = [];
  const seen = new Map<string, Criterion>();

  if (files.length === 0) warnings.push(`No requirement files found in: ${[paths].flat().join(', ')}`);

  for (const file of files) {
    const content = decode(readFileSync(file));
    const shown = relative(cwd, file) || file;
    const found = extname(file).toLowerCase() === '.csv'
      ? parseCsvRequirements(content, shown, idPattern, warnings)
      : parseMarkdownRequirements(content, shown, idPattern);
    for (const criterion of found) {
      const earlier = seen.get(criterion.id);
      if (earlier) {
        warnings.push(`${criterion.id} is defined twice: ${earlier.source.file}:${earlier.source.line} and ${criterion.source.file}:${criterion.source.line}. The first one is used.`);
        continue;
      }
      seen.set(criterion.id, criterion);
      criteria.push(criterion);
    }
  }
  return { criteria, warnings };
}

function expandPaths(paths: string[], cwd: string): string[] {
  const out: string[] = [];
  for (const p of paths) {
    const full = resolve(cwd, p);
    let stat;
    try {
      stat = statSync(full);
    } catch {
      throw new Error(`criteria-coverage: requirements path not found: ${p}`);
    }
    if (stat.isDirectory()) {
      for (const entry of readdirSync(full).sort()) {
        if (entry.startsWith('.') || entry === 'node_modules') continue;
        const child = join(full, entry);
        if (statSync(child).isDirectory()) out.push(...expandPaths([child], cwd));
        else if (REQUIREMENT_EXTENSIONS.has(extname(entry).toLowerCase())) out.push(child);
      }
    } else {
      out.push(full);
    }
  }
  return out;
}

/**
 * Excel on a Turkish (or other Windows) locale often saves CSV as Windows-1254 rather than UTF-8.
 * Try strict UTF-8 first and fall back to the Windows code page.
 */
export function decode(buffer: Buffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    try {
      text = new TextDecoder('windows-1254').decode(buffer);
    } catch {
      text = buffer.toString('latin1');
    }
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function splitManual(text: string): { text: string; manual: boolean } {
  if (!MANUAL_MARKER.test(text)) return { text: text.trim(), manual: false };
  return { text: text.replace(MANUAL_MARKER, '').replace(/\s{2,}/g, ' ').trim(), manual: true };
}

/**
 * A criterion is a line whose first token is an id:
 *
 *   - **AC-1** Text            (list item, any marker, checkbox allowed)
 *   ### AC-1: Text             (heading)
 *   | AC-1 | Text | ... |      (table row: first cell is the id, second is the text)
 *
 * Ids that appear later in a sentence are references, not definitions, and are ignored.
 * The nearest heading that is not itself a criterion becomes the group.
 */
export function parseMarkdownRequirements(content: string, file: string, idPattern = DEFAULT_ID_PATTERN): Criterion[] {
  const lines = content.split(/\r?\n/);
  const idAtStart = new RegExp(`^[*_\`[]*(${idPattern})[*_\`\\]]*\\s*[:.)\\-]?\\s*(.*)$`);
  const criteria: Criterion[] = [];
  let group = '';
  let inFence = false;

  // A list item may wrap onto indented lines; those lines belong to the criterion above.
  let open: Criterion | undefined;

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) {
      inFence = !inFence;
      open = undefined;
      return;
    }
    if (inFence) return;
    if (line === '') {
      open = undefined;
      return;
    }
    if (open && /^\s+/.test(raw) && !/^([-*+]|\d+[.)]|#|\|)\s?/.test(line)) {
      const more = splitManual(stripInline(line));
      open.text = `${open.text} ${more.text}`.trim();
      open.manual ||= more.manual;
      return;
    }
    open = undefined;

    let body: string | undefined;
    let isHeading = false;

    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      isHeading = true;
      body = heading[1].replace(/\s+#+\s*$/, '');
    } else if (line.startsWith('|')) {
      const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      if (cells.length >= 2 && new RegExp(`^[*_\`]*(${idPattern})[*_\`]*$`).test(cells[0])) {
        body = `${cells[0]} ${cells[1]}`;
      }
    } else {
      const item = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(line);
      body = item?.[1];
    }
    if (body === undefined) return;

    const match = idAtStart.exec(body);
    if (!match) {
      if (isHeading) group = stripInline(body);
      return;
    }
    const { text, manual } = splitManual(stripInline(match[2]));
    const criterion: Criterion = { id: match[1], text, group, manual, source: { file, line: index + 1 } };
    criteria.push(criterion);
    if (!isHeading && !line.startsWith('|')) open = criterion;
  });
  return criteria;
}

function stripInline(text: string): string {
  return text.replace(/\*\*|__|`/g, '').trim();
}

const ID_COLUMNS = ['id', 'key', 'criterion id', 'criteria id', 'ac id', 'ac', 'requirement id', 'kod', 'no'];
const TEXT_COLUMNS = ['text', 'criterion', 'acceptance criterion', 'acceptance criteria', 'description', 'title', 'summary', 'aciklama', 'açıklama', 'kriter', 'kabul kriteri'];
const GROUP_COLUMNS = ['group', 'feature', 'story', 'user story', 'epic', 'section', 'area', 'grup', 'ozellik', 'özellik'];
const MANUAL_COLUMNS = ['manual', 'manuel'];
const TYPE_COLUMNS = ['type', 'automation', 'test type', 'tip', 'test tipi'];

/** CSV exported from Excel, Jira or a test management tool. Delimiter (comma, semicolon or tab) is detected. */
export function parseCsvRequirements(content: string, file: string, idPattern = DEFAULT_ID_PATTERN, warnings: string[] = []): Criterion[] {
  const rows = parseCsv(content);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const find = (names: string[]) => header.findIndex((h) => names.includes(h));
  const idCol = find(ID_COLUMNS);
  const textCol = find(TEXT_COLUMNS);
  const groupCol = find(GROUP_COLUMNS);
  const manualCol = find(MANUAL_COLUMNS);
  const typeCol = find(TYPE_COLUMNS);

  if (idCol < 0) {
    warnings.push(`${file}: no id column found. Expected one of: ${ID_COLUMNS.slice(0, 4).join(', ')}.`);
    return [];
  }
  const idOnly = new RegExp(`^${idPattern}$`);
  const criteria: Criterion[] = [];
  rows.slice(1).forEach((row, i) => {
    const id = (row[idCol] ?? '').trim();
    if (id === '') return;
    if (!idOnly.test(id)) {
      warnings.push(`${file}:${i + 2}: "${id}" does not match the id pattern and was skipped.`);
      return;
    }
    const rawText = textCol >= 0 ? row[textCol] ?? '' : '';
    const split = splitManual(rawText);
    const flag = (manualCol >= 0 ? row[manualCol] : '')?.trim().toLowerCase() ?? '';
    const type = (typeCol >= 0 ? row[typeCol] : '')?.trim().toLowerCase() ?? '';
    const manual = split.manual || ['yes', 'y', 'true', 'x', '1', 'evet', 'e'].includes(flag) || type === 'manual' || type === 'manuel';
    criteria.push({
      id,
      text: split.text.replace(/\s+/g, ' '),
      group: groupCol >= 0 ? (row[groupCol] ?? '').trim() : '',
      manual,
      source: { file, line: i + 2 },
    });
  });
  return criteria;
}

/** RFC 4180 CSV with quoted fields, escaped quotes and line breaks inside quotes. */
export function parseCsv(content: string): string[][] {
  const firstLine = content.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = [';', '\t', ','].reduce((best, d) => (count(firstLine, d) > count(firstLine, best) ? d : best), ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (quoted) {
      if (c === '"' && content[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"' && field === '') {
      quoted = true;
    } else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && content[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}

function count(text: string, ch: string): number {
  return text.split(ch).length - 1;
}
