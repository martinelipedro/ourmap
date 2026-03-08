#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");

function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
      continue;
    }

    current += char;
  }

  cells.push(current.trim());
  return cells;
}

function normalizeHeader(text) {
  return String(text ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getColumnIndex(headers, aliases) {
  const normalizedHeaders = headers.map(normalizeHeader);
  return normalizedHeaders.findIndex((header) => aliases.includes(header));
}

function parseCoords(rawCoords) {
  const matches = String(rawCoords ?? "").match(/-?\d+(?:\.\d+)?/g);
  if (!matches || matches.length < 2) return null;

  const lat = Number(matches[0]);
  const lng = Number(matches[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return { lat, lng };
}

function normalizeField(value) {
  const text = String(value ?? "").trim();
  return text === "" ? "-" : text;
}

function buildEntry(row, indexByColumn, id) {
  const place = normalizeField(row[indexByColumn.local]);
  const title = normalizeField(row[indexByColumn.titulo]);
  const description = normalizeField(row[indexByColumn.descricao]);
  const date = normalizeField(row[indexByColumn.data]);
  const coords = parseCoords(row[indexByColumn.coords]);
  if (!coords) return null;

  const normalizedPlace = place
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  return {
    id,
    lugar: place,
    titulo: title,
    descricao: description,
    data: date,
    lat: coords.lat,
    lng: coords.lng,
    destaque: normalizedPlace === "nossa praca",
  };
}

function convertCsvToJson(inputPath, outputPath) {
  const raw = fs.readFileSync(inputPath, "utf8");
  const rows = raw
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => parseCsvLine(line))
    .filter((cells) => cells.some((cell) => cell.trim() !== ""));

  if (rows.length === 0) {
    throw new Error("CSV vazio.");
  }

  const headerRowIndex = rows.findIndex((cells) => {
    const normalized = cells.map(normalizeHeader);
    return normalized.includes("local") && normalized.includes("coords");
  });

  if (headerRowIndex === -1) {
    throw new Error("Cabecalho nao encontrado. Esperado: local, titulo, descricao, data, coords.");
  }

  const headers = rows[headerRowIndex];
  const indexByColumn = {
    local: getColumnIndex(headers, ["local"]),
    titulo: getColumnIndex(headers, ["titulo", "ttiulo"]),
    descricao: getColumnIndex(headers, ["descricao"]),
    data: getColumnIndex(headers, ["data"]),
    coords: getColumnIndex(headers, ["coords"]),
  };

  const missing = Object.entries(indexByColumn)
    .filter(([, index]) => index === -1)
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new Error(`Colunas obrigatorias ausentes: ${missing.join(", ")}`);
  }

  const output = [];
  const skippedLines = [];

  rows.slice(headerRowIndex + 1).forEach((row, i) => {
    const csvLineNumber = headerRowIndex + 2 + i;
    const entry = buildEntry(row, indexByColumn, output.length + 1);
    if (!entry) {
      skippedLines.push(csvLineNumber);
      return;
    }
    output.push(entry);
  });

  fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");

  return {
    total: output.length,
    skippedLines,
  };
}

function main() {
  const inputPath = path.resolve(process.cwd(), process.argv[2] || "lugarescsv.csv");
  const outputPath = path.resolve(process.cwd(), process.argv[3] || "memorias.json");

  const result = convertCsvToJson(inputPath, outputPath);
  console.log(`Conversao concluida: ${result.total} memorias salvas em ${outputPath}`);

  if (result.skippedLines.length > 0) {
    console.log(`Linhas ignoradas por falta de coordenadas: ${result.skippedLines.join(", ")}`);
  }
}

main();
