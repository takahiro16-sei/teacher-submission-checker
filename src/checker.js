export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  const normalized = String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  row.push(field);
  rows.push(row);

  return rows.filter((currentRow) => currentRow.some((cell) => String(cell).trim() !== ""));
}

export function rowsToObjects(rows) {
  if (!rows.length) {
    return { headers: [], records: [] };
  }

  const headers = rows[0].map((header, index) => normalizeHeader(header) || `列${index + 1}`);
  const records = rows.slice(1).map((row, rowIndex) => {
    const record = { __rowNumber: rowIndex + 2 };
    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });
    return record;
  });

  return { headers, records };
}

export function normalizeHeader(value) {
  return String(value ?? "").trim().replace(/^\uFEFF/, "");
}

export function normalizeKey(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function analyzeSubmissions({
  rosterRecords,
  submissionRecords,
  rosterIdField,
  rosterNameField,
  submissionIdField,
  submissionNameField,
}) {
  const roster = rosterRecords
    .map((record) => {
      const id = normalizeKey(record[rosterIdField]);
      const name = String(record[rosterNameField] ?? "").trim();
      const fallbackName = normalizeKey(name);
      const key = id || fallbackName;
      return {
        key,
        id: String(record[rosterIdField] ?? "").trim(),
        name,
        rowNumber: record.__rowNumber,
        raw: record,
      };
    })
    .filter((student) => student.key);

  const rosterByKey = new Map(roster.map((student) => [student.key, student]));
  const submissionsByKey = new Map();
  const outsideRoster = [];

  submissionRecords.forEach((record) => {
    const id = normalizeKey(record[submissionIdField]);
    const name = String(record[submissionNameField] ?? "").trim();
    const fallbackName = normalizeKey(name);
    const key = id || fallbackName;
    const submission = {
      key,
      id: String(record[submissionIdField] ?? "").trim(),
      name,
      rowNumber: record.__rowNumber,
      raw: record,
    };

    if (!key) {
      outsideRoster.push(submission);
      return;
    }

    if (!rosterByKey.has(key)) {
      outsideRoster.push(submission);
    }

    const existing = submissionsByKey.get(key) ?? [];
    existing.push(submission);
    submissionsByKey.set(key, existing);
  });

  const submitted = [];
  const missing = [];
  const duplicates = [];

  roster.forEach((student) => {
    const submissions = submissionsByKey.get(student.key) ?? [];
    if (submissions.length > 0) {
      submitted.push({ student, submissions });
    } else {
      missing.push(student);
    }
    if (submissions.length > 1) {
      duplicates.push({ student, submissions });
    }
  });

  return {
    summary: {
      rosterCount: roster.length,
      submittedCount: submitted.length,
      missingCount: missing.length,
      outsideRosterCount: outsideRoster.length,
      duplicateCount: duplicates.length,
      submissionCount: submissionRecords.length,
      completionRate: roster.length ? Math.round((submitted.length / roster.length) * 1000) / 10 : 0,
    },
    submitted,
    missing,
    outsideRoster,
    duplicates,
  };
}

export function toCsv(rows, headers) {
  const lines = [headers.map(escapeCsvCell).join(",")];
  rows.forEach((row) => {
    lines.push(headers.map((header) => escapeCsvCell(row[header] ?? "")).join(","));
  });
  return lines.join("\n");
}

function escapeCsvCell(value) {
  const cell = String(value ?? "");
  if (/[",\n]/.test(cell)) {
    return `"${cell.replaceAll('"', '""')}"`;
  }
  return cell;
}

export function buildMissingCsv(missing) {
  const rows = missing.map((student) => ({
    "出席番号": student.id,
    "氏名": student.name,
  }));
  return toCsv(rows, ["出席番号", "氏名"]);
}

export function guessField(headers, candidates) {
  const normalizedCandidates = candidates.map(normalizeKey);
  return headers.find((header) => normalizedCandidates.includes(normalizeKey(header))) ?? headers[0] ?? "";
}
