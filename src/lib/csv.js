import { DomainError } from '../domain/errors.js';

// A small CSV reader (RFC 4180 style): commas, double-quoted cells that may
// hold commas or line breaks, "" for a quote inside a cell, \n or \r\n lines,
// and an optional byte-order mark that Excel adds.
//
// Returns [{ line, cells }]. `line` counts every record in the file from 1, so
// an error can say "row 7" the way a spreadsheet numbers it. Blank lines are
// dropped. Cells are trimmed.
export function parseCsv(text) {
  const source = String(text).replace(/^﻿/, '');
  const records = [];
  let cells = [];
  let cell = '';
  let inQuotes = false;

  const endRecord = () => {
    cells.push(cell);
    records.push(cells);
    cells = [];
    cell = '';
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === '') {
      inQuotes = true;
    } else if (char === ',') {
      cells.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1;
      endRecord();
    } else {
      cell += char;
    }
  }

  if (inQuotes) {
    throw new DomainError('VALIDATION', 'The CSV has a quote that is never closed');
  }

  if (cell !== '' || cells.length > 0) endRecord();

  return records
    .map((record, index) => ({ line: index + 1, cells: record.map((c) => c.trim()) }))
    .filter(({ cells: record }) => record.some((c) => c !== ''));
}
