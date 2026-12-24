import { RankedItem, TierAssignment, TierConfig } from './types';

interface ParsedImportResult {
  items: RankedItem[];
  skippedCount: number;
  warnings: string[];
}

export function generateItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeOptionalString(val: unknown): string | undefined {
  if (val === null || val === undefined) return undefined;
  const trimmed = String(val).trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * RFC 4180-compliant CSV parser supporting quoted commas, escaped double quotes (`""`),
 * CRLF/LF line endings, and embedded newlines inside quoted fields.
 */
function parseRfc4180Csv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, ''); // Strip UTF-8 BOM if present
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 2;
        } else {
          inQuotes = false;
          i += 1;
        }
      } else {
        currentField += ch;
        i += 1;
      }
      continue;
    }

    if (ch === '"' && currentField.length === 0) {
      inQuotes = true;
      i += 1;
      continue;
    }

    if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
      i += 1;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      currentRow.push(currentField);
      currentField = '';
      if (currentRow.some((cell) => cell.trim().length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }

    currentField += ch;
    i += 1;
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((cell) => cell.trim().length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

const HEADER_ALIASES: Record<string, keyof RankedItem> = {
  title: 'title',
  name: 'title',
  item: 'title',
  details: 'details',
  description: 'details',
  notes: 'details',
  note: 'details',
  image: 'image',
  imageurl: 'image',
  image_url: 'image',
  photo: 'image',
  date: 'date',
  city: 'city',
  city_name: 'city',
  cityname: 'city',
  country: 'country',
  country_name: 'country',
  countryname: 'country',
  tag: 'tag',
  category: 'tag',
  flag: 'flag',
  subtitle: 'subtitle',
};

export function parseCsvItems(csvText: string): ParsedImportResult {
  const rows = parseRfc4180Csv(csvText);
  if (rows.length === 0) {
    return { items: [], skippedCount: 0, warnings: ['CSV input is empty.'] };
  }

  const rawHeaders = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const columnMap = new Map<number, keyof RankedItem>();
  rawHeaders.forEach((h, idx) => {
    const mapped = HEADER_ALIASES[h] ?? HEADER_ALIASES[h.replace(/_/g, '')];
    if (mapped && !Array.from(columnMap.values()).includes(mapped)) {
      columnMap.set(idx, mapped);
    }
  });

  if (!Array.from(columnMap.values()).includes('title')) {
    return {
      items: [],
      skippedCount: Math.max(0, rows.length - 1),
      warnings: ['Missing required "title" column header in CSV.'],
    };
  }

  const now = Date.now();
  const items: RankedItem[] = [];
  let skippedCount = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const draft: Partial<RankedItem> = {};
    columnMap.forEach((field, colIdx) => {
      const value = normalizeOptionalString(row[colIdx]);
      if (value !== undefined) {
        (draft as Record<string, unknown>)[field] = value;
      }
    });

    const title = normalizeOptionalString(draft.title);
    if (!title) {
      skippedCount += 1;
      continue;
    }

    items.push({
      id: generateItemId(),
      title,
      details: draft.details,
      image: draft.image,
      date: draft.date,
      city: draft.city,
      country: draft.country,
      tag: draft.tag,
      flag: draft.flag,
      subtitle: draft.subtitle,
      createdAt: now + r,
    });
  }

  const warnings: string[] = [];
  if (skippedCount > 0) {
    warnings.push(
      `${skippedCount} ${skippedCount === 1 ? 'row' : 'rows'} skipped (missing title).`
    );
  }
  return { items, skippedCount, warnings };
}

function normalizeRawJsonObject(raw: unknown, createdAt: number): RankedItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = normalizeOptionalString(obj.title ?? obj.name);
  if (!title) return null;

  return {
    id: generateItemId(),
    title,
    details: normalizeOptionalString(obj.details ?? obj.description ?? obj.notes),
    image: normalizeOptionalString(obj.image ?? obj.imageUrl ?? obj.image_url),
    date: normalizeOptionalString(obj.date),
    city: normalizeOptionalString(obj.city ?? obj.city_name ?? obj.cityName),
    country: normalizeOptionalString(obj.country ?? obj.country_name ?? obj.countryName),
    tag: normalizeOptionalString(obj.tag ?? obj.category),
    flag: normalizeOptionalString(obj.flag),
    subtitle: normalizeOptionalString(obj.subtitle),
    createdAt,
  };
}

export function parseJsonItems(jsonText: string): ParsedImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      items: [],
      skippedCount: 0,
      warnings: [`Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`],
    };
  }

  let list: unknown[];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as Record<string, unknown>).items)
  ) {
    list = (parsed as Record<string, unknown>).items as unknown[];
  } else {
    return {
      items: [],
      skippedCount: 0,
      warnings: ['JSON must be an array of items or an object with an "items" array.'],
    };
  }

  const now = Date.now();
  const items: RankedItem[] = [];
  let skippedCount = 0;

  list.forEach((entry, idx) => {
    const normalized = normalizeRawJsonObject(entry, now + idx);
    if (!normalized) {
      skippedCount += 1;
    } else {
      items.push(normalized);
    }
  });

  const warnings: string[] = [];
  if (skippedCount > 0) {
    warnings.push(
      `${skippedCount} ${skippedCount === 1 ? 'row' : 'rows'} skipped (missing title).`
    );
  }

  return { items, skippedCount, warnings };
}

function escapeCsvCell(value: string | number | undefined): string {
  if (value === undefined || value === null) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAssignmentsToCsv(assignments: readonly TierAssignment[]): string {
  const headers = ['rank', 'tier', 'title', 'details', 'date', 'city', 'country', 'image'];
  const lines = [headers.join(',')];

  for (const entry of assignments) {
    const { rank, tierLabel, item } = entry;
    lines.push(
      [
        escapeCsvCell(rank),
        escapeCsvCell(tierLabel),
        escapeCsvCell(item.title),
        escapeCsvCell(item.details),
        escapeCsvCell(item.date),
        escapeCsvCell(item.city),
        escapeCsvCell(item.country),
        escapeCsvCell(item.image),
      ].join(',')
    );
  }

  return lines.join('\r\n');
}

export function exportAssignmentsToJson(
  assignments: readonly TierAssignment[],
  config: TierConfig
): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    config: {
      tierCount: config.tierCount,
      distribution: config.distribution,
      spreadZ: config.spreadZ,
      pyramidRatio: config.pyramidRatio,
      ...(config.customLabels?.length ? { customLabels: config.customLabels } : {}),
    },
    items: assignments.map(({ rank, tierLabel, item }) => ({
      id: item.id,
      rank,
      tier: tierLabel,
      title: item.title,
      createdAt: item.createdAt,
      ...(item.flag ? { flag: item.flag } : {}),
      ...(item.details ? { details: item.details } : {}),
      ...(item.date ? { date: item.date } : {}),
      ...(item.city ? { city: item.city } : {}),
      ...(item.country ? { country: item.country } : {}),
      ...(item.tag ? { tag: item.tag } : {}),
      ...(item.subtitle ? { subtitle: item.subtitle } : {}),
      ...(item.image ? { image: item.image } : {}),
    })),
  };

  return JSON.stringify(payload, null, 2);
}

export function triggerTextDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SAMPLE_CSV_TEMPLATE = [
  'title,details,date,city,country,image',
  '"Cycling the Shimanami Kaido","70 km across 6 islands, suspension bridges, and coastal views.",2026-12-08,Onomichi,Japan,',
  '"Chaozhou Beef Hotpot","Freshly sliced cuts blanched for 8 seconds in clear broth.",2026-11-13,Chaozhou,China,',
].join('\r\n');

export const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  [
    {
      title: 'Cycling the Shimanami Kaido',
      details: '70 km across 6 islands, suspension bridges, and coastal views.',
      date: '2026-12-08',
      city: 'Onomichi',
      country: 'Japan',
    },
    {
      title: 'Chaozhou Beef Hotpot',
      details: 'Freshly sliced cuts blanched for 8 seconds in clear broth.',
      date: '2026-11-13',
      city: 'Chaozhou',
      country: 'China',
    },
  ],
  null,
  2
);
