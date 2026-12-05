export type ParsedCardInput = {
  front: string;
  back: string;
  topic?: string | null;
};

export function normalizeCardText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function jaccardTokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeCardText(a).split(' ').filter(Boolean));
  const tokensB = new Set(normalizeCardText(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 && tokensB.size === 0) return 1;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function isDuplicateCard(
  candidate: ParsedCardInput,
  existing: Array<{ front: string; back: string }>,
): boolean {
  const normFront = normalizeCardText(candidate.front);
  if (!normFront) return true;

  for (const card of existing) {
    const existingFront = normalizeCardText(card.front);
    if (existingFront === normFront) return true;
    if (
      normFront.length >= 16 &&
      existingFront.length >= 16 &&
      jaccardTokenSimilarity(normFront, existingFront) >= 0.88
    ) {
      return true;
    }
  }
  return false;
}

export function deduplicateCards<T extends ParsedCardInput>(
  incoming: T[],
  existing: Array<{ front: string; back: string }>,
): { unique: T[]; duplicateCount: number } {
  const seen: Array<{ front: string; back: string }> = [...existing];
  const unique: T[] = [];
  let duplicateCount = 0;

  for (const item of incoming) {
    if (isDuplicateCard(item, seen)) {
      duplicateCount++;
      continue;
    }
    seen.push({ front: item.front, back: item.back });
    unique.push(item);
  }

  return { unique, duplicateCount };
}

function splitCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Parses CSV (`front,back,topic`) or Anki-style TSV (`front\tback[\ttopic]`).
 */
export function parseFlashcardImport(raw: string): {
  cards: ParsedCardInput[];
  skippedInvalid: number;
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) return { cards: [], skippedInvalid: 0 };

  const isTsv = lines[0]!.includes('\t');
  const cards: ParsedCardInput[] = [];
  let skippedInvalid = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const cols = isTsv ? line.split('\t').map((c) => c.trim()) : splitCsvRow(line);

    const front = cols[0] ?? '';
    const back = cols[1] ?? '';
    const topic = cols[2] || null;

    if (i === 0 && front.toLowerCase() === 'front' && back.toLowerCase() === 'back') {
      continue;
    }

    if (front.length < 2 || back.length < 1) {
      skippedInvalid++;
      continue;
    }

    cards.push({
      front: front.slice(0, 1000),
      back: back.slice(0, 2000),
      topic: topic ? topic.slice(0, 100) : null,
    });
  }

  return { cards, skippedInvalid };
}

function csvEscape(val: string): string {
  if (/[",\r\n]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function serializeFlashcardsCsv(
  cards: Array<{ front: string; back: string; topic?: string | null }>,
): string {
  const rows = ['front,back,topic'];
  for (const c of cards) {
    rows.push(`${csvEscape(c.front)},${csvEscape(c.back)},${csvEscape(c.topic ?? '')}`);
  }
  return rows.join('\r\n') + '\r\n';
}
