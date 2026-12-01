import {
  cleanText,
  edgesFromReferences,
  normalizeDoi,
  normalizeEntry,
  normalizeTitle
} from './model.js';

function uniqueEntries(rawEntries) {
  const usedIds = new Set();
  return rawEntries.map((raw, index) => {
    const entry = normalizeEntry(raw, index);
    const baseId = entry.id || `entry-${index + 1}`;
    let id = baseId;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);
    return { ...entry, id };
  });
}

function buildAliasMap(entries) {
  const aliases = new Map();
  for (const entry of entries) {
    for (const value of [entry.id, entry.key, entry.doi, entry.title]) {
      const key = normalizeDoi(value);
      if (key && !aliases.has(key)) aliases.set(key, entry.id);
    }
  }
  return aliases;
}

function resolveEdgeEndpoint(value, entries, aliases) {
  if (typeof value === 'number' && Number.isInteger(value) && entries[value]) {
    return entries[value].id;
  }
  if (value && typeof value === 'object') {
    value = value.id ?? value.key ?? value.doi ?? value.title ?? '';
  }
  const text = cleanText(value);
  if (!text) return null;
  return aliases.get(normalizeDoi(text)) ?? aliases.get(normalizeTitle(text)) ?? null;
}

function edgesFromExplicitList(rawEdges, entries) {
  if (!Array.isArray(rawEdges)) return { edges: [], unresolved: [] };
  const aliases = buildAliasMap(entries);
  const edges = [];
  const unresolved = [];
  const seen = new Set();

  for (const edge of rawEdges) {
    if (!edge || typeof edge !== 'object') continue;
    const fromValue = edge.from ?? edge.source ?? edge.citing ?? edge.cites;
    const toValue = edge.to ?? edge.target ?? edge.cited ?? edge.reference;
    const fromEntryId = resolveEdgeEndpoint(fromValue, entries, aliases);
    const toEntryId = resolveEdgeEndpoint(toValue, entries, aliases);
    if (!fromEntryId || !toEntryId) {
      unresolved.push({ edge, reason: '引用端点未找到' });
      continue;
    }
    if (fromEntryId === toEntryId) continue;
    const key = `${fromEntryId}\u0000${toEntryId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({
      id: `explicit-${edges.length + 1}`,
      fromEntryId,
      toEntryId,
      reference: cleanText(toValue)
    });
  }
  return { edges, unresolved };
}

function finishLibrary(name, format, entries, explicitEdges = []) {
  if (!entries.length) {
    return { ok: false, error: '没有识别到任何文献记录。请检查文件格式与字段名。' };
  }
  const fromReferences = edgesFromReferences(entries);
  const explicit = edgesFromExplicitList(explicitEdges, entries);
  const seen = new Set();
  const sourceEdges = [];

  for (const edge of [...fromReferences.edges, ...explicit.edges]) {
    const key = `${edge.fromEntryId}\u0000${edge.toEntryId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    sourceEdges.push({ ...edge, id: `source-${sourceEdges.length + 1}` });
  }

  const unresolved = [...fromReferences.unresolved, ...explicit.unresolved];
  const warnings = [];
  if (unresolved.length) {
    warnings.push(`${unresolved.length} 个引用目标未在书目中找到，已跳过。`);
  }
  return {
    ok: true,
    library: {
      name,
      sourceFormat: format,
      importedAt: new Date().toISOString(),
      entries,
      sourceEdges,
      unresolved,
      demo: false
    },
    warnings
  };
}

function recordsFromJson(data) {
  if (Array.isArray(data)) return { records: data, explicitEdges: [] };
  if (!data || typeof data !== 'object') return { records: [], explicitEdges: [] };

  const listKey = [
    'entries',
    'items',
    'records',
    'works',
    'papers',
    'bibliography',
    'nodes',
    'data',
    'references'
  ].find((key) => {
    if (!Array.isArray(data[key])) return false;
    if (key !== 'references') return true;
    return data[key].some(
      (item) =>
        item &&
        typeof item === 'object' &&
        (item.title || item.authors || item.author || item.key || item.doi)
    );
  });
  const explicitEdges =
    data.edges ?? data.links ?? data.citations ?? data.citationEdges ?? data.relations ?? [];

  if (listKey) {
    const records = data[listKey].map((record) => {
      if (record && typeof record === 'object' && record.data && typeof record.data === 'object') {
        return { ...record.data, id: record.id ?? record.data.id };
      }
      return record;
    });
    return { records, explicitEdges };
  }

  const entriesObject = ['entries', 'items', 'records', 'works', 'papers'].find(
    (key) => data[key] && typeof data[key] === 'object'
  );
  if (entriesObject) {
    return {
      records: Object.entries(data[entriesObject]).map(([key, value]) => ({
        key,
        ...(value && typeof value === 'object' ? value : { title: value })
      })),
      explicitEdges
    };
  }
  return { records: [], explicitEdges };
}

function parseJson(text) {
  const data = JSON.parse(text);
  const { records, explicitEdges } = recordsFromJson(data);
  return { entries: uniqueEntries(records), explicitEdges };
}

function splitReferenceField(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  return cleanText(value)
    .split(/\s*[;,|]\s*/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function readBalanced(source, start, open = '{', close = '}') {
  let depth = 0;
  let value = '';
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (char === open) {
      depth += 1;
      if (depth === 1) continue;
    } else if (char === close) {
      depth -= 1;
      if (depth === 0) return { value, end: index + 1 };
    }
    if (depth > 0) value += char;
  }
  return { value, end: source.length };
}

function parseBibtexFields(source, position, closing = '}') {
  const fields = {};
  let index = position;
  while (index < source.length) {
    while (index < source.length && /[\s,]/.test(source[index])) index += 1;
    if (source[index] === closing) return { fields, end: index + 1 };
    if (source[index] === '@') break;

    const nameMatch = source.slice(index).match(/^([\w-]+)\s*=/);
    if (!nameMatch) {
      index += 1;
      continue;
    }
    const name = nameMatch[1].toLowerCase();
    index += nameMatch[0].length;
    while (index < source.length && /\s/.test(source[index])) index += 1;

    let value = '';
    if (source[index] === '{') {
      const result = readBalanced(source, index);
      value = result.value;
      index = result.end;
    } else if (source[index] === '"') {
      index += 1;
      while (index < source.length) {
        if (source[index] === '"' && source[index - 1] !== '\\') break;
        value += source[index];
        index += 1;
      }
      index += 1;
    } else {
      const start = index;
      while (index < source.length && source[index] !== ',' && source[index] !== closing) {
        index += 1;
      }
      value = source.slice(start, index);
    }
    fields[name] = cleanText(value);
  }
  return { fields, end: index };
}

function parseBibtex(text) {
  const records = [];
  let cursor = 0;
  while (cursor < text.length) {
    const at = text.indexOf('@', cursor);
    if (at < 0) break;
    const typeMatch = text.slice(at + 1).match(/^\s*([a-zA-Z]+)\s*[{(]/);
    if (!typeMatch) {
      cursor = at + 1;
      continue;
    }
    const type = typeMatch[1].toLowerCase();
    const openingIndex = at + 1 + typeMatch[0].length - 1;
    const opening = text[openingIndex];
    const closing = text[openingIndex] === '(' ? ')' : '}';
    if (type === 'comment' || type === 'string' || type === 'preamble') {
      const skipped = readBalanced(text, openingIndex, opening, closing);
      cursor = skipped.end;
      continue;
    }
    const keyStart = openingIndex + 1;
    const comma = text.indexOf(',', keyStart);
    if (comma < 0) break;
    const key = text.slice(keyStart, comma).trim();
    const { fields, end } = parseBibtexFields(text, comma + 1, closing);
    cursor = end;

    const references = splitReferenceField(
      fields.references ?? fields.refs ?? fields.cites ?? fields.citations
    );
    records.push({
      id: key || fields.id,
      key,
      type,
      title: fields.title ?? fields.booktitle ?? '未命名文献',
      authors: fields.author ?? fields.editor ?? '',
      year: fields.year ?? fields.date,
      venue: fields.journal ?? fields.booktitle ?? fields.publisher ?? fields.school,
      doi: fields.doi,
      url: fields.url,
      abstract: fields.abstract,
      volume: fields.volume,
      pages: fields.pages,
      references
    });
  }
  return { entries: uniqueEntries(records), explicitEdges: [] };
}

function detectDelimiter(text) {
  const line = text.split(/\r?\n/).find((candidate) => candidate.trim()) ?? '';
  const counts = [
    [',', (line.match(/,/g) ?? []).length],
    ['\t', (line.match(/\t/g) ?? []).length],
    [';', (line.match(/;/g) ?? []).length]
  ];
  return counts.sort((left, right) => right[1] - left[1])[0][0];
}

function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function parseCsv(text) {
  const delimiter = detectDelimiter(text);
  const rows = parseDelimited(text, delimiter).filter((row) =>
    row.some((cell) => cell.trim())
  );
  if (!rows.length) return { entries: [], explicitEdges: [] };
  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const records = rows.slice(1).map((row, index) => {
    const record = {};
    headers.forEach((header, column) => {
      record[header] = row[column]?.trim() ?? '';
    });
    record.id = record.id || record.key || `csv-${index + 1}`;
    record.authors = record.authors || record.author;
    record.references = splitReferenceField(record.references || record.refs || record.cites);
    return record;
  });
  return { entries: uniqueEntries(records), explicitEdges: [] };
}

function parseRis(text) {
  const records = [];
  let current = null;
  const flush = () => {
    if (!current) return;
    records.push({
      id: current.id || current.key || `ris-${records.length + 1}`,
      key: current.key,
      type: current.type,
      title: current.title,
      authors: current.authors,
      year: current.year,
      venue: current.venue,
      doi: current.doi,
      url: current.url,
      abstract: current.abstract,
      references: splitReferenceField(current.references)
    });
    current = null;
  };

  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9]{2})\s*-\s*(.*)$/);
    if (!match) continue;
    const [, tag, value] = match;
    if (tag === 'TY') {
      flush();
      current = { type: value, authors: [] };
    } else if (!current) {
      current = { authors: [] };
    }
    if (tag === 'ER') {
      flush();
    } else if (tag === 'TI' || tag === 'T1') current.title = value;
    else if (tag === 'AU' || tag === 'A1') current.authors.push(cleanText(value));
    else if (tag === 'PY' || tag === 'Y1') current.year = value;
    else if (tag === 'JO' || tag === 'JF' || tag === 'T2') current.venue = value;
    else if (tag === 'DO') current.doi = value;
    else if (tag === 'UR') current.url = value;
    else if (tag === 'AB' || tag === 'N2') current.abstract = value;
    else if (tag === 'ID') current.id = value;
    else if (tag === 'C1' || tag === 'C2' || tag === 'C3') current.references = value;
  }
  flush();
  return { entries: uniqueEntries(records), explicitEdges: [] };
}

export function importBibliography(filename, text) {
  const name = filename || '未命名书目';
  const lower = name.toLowerCase();
  let parsed;
  let format = 'bibtex';

  try {
    if (lower.endsWith('.json') || /^\s*[\[{]/.test(text)) {
      format = 'json';
      parsed = parseJson(text);
    } else if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
      format = lower.endsWith('.tsv') ? 'tsv' : 'csv';
      parsed = parseCsv(text);
    } else if (lower.endsWith('.ris')) {
      format = 'ris';
      parsed = parseRis(text);
    } else {
      parsed = parseBibtex(text);
    }
  } catch (error) {
    return {
      ok: false,
      error: `无法解析 ${name}：${error instanceof Error ? error.message : '文件格式有误'}`
    };
  }

  return finishLibrary(name, format, parsed.entries, parsed.explicitEdges);
}

export function exportLibrary(library, merges = []) {
  return JSON.stringify(
    {
      version: 1,
      name: library.name,
      exportedAt: new Date().toISOString(),
      entries: library.entries,
      edges: library.sourceEdges.map((edge) => ({
        from: edge.fromEntryId,
        to: edge.toEntryId
      })),
      merges
    },
    null,
    2
  );
}
