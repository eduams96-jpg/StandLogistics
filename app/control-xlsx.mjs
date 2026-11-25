import { posix } from 'node:path';
import { decodeXml, zipEntries } from './bulk-import.mjs';

const attribute = (text, name) =>
  decodeXml(new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(text)?.[1] || '');
const strings = (text) =>
  [...text.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => decodeXml(part[1])).join('');
const field = (text, name) =>
  decodeXml(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)</' + name + '>').exec(text)?.[1] || '');

export function readControlWorkbook(dataBase64) {
  const buffer = Buffer.from(String(dataBase64 || ''), 'base64');
  if (!buffer.length || buffer.length > 5 * 1024 * 1024)
    throw new Error('O ficheiro deve ter entre 1 byte e 5 MiB.');
  const zip = zipEntries(buffer);
  const xml = (name) =>
    zip
      .get(name)
      ?.toString('utf8')
      .replace(/<(\/?)[\w.-]+:/g, '<$1') || '';
  const book = xml('xl/workbook.xml');
  const styles = xml('xl/styles.xml');
  const fills = [...field(styles, 'fills').matchAll(/<fill\b[^>]*>([\s\S]*?)<\/fill>/g)].map(([, contents]) =>
    attribute(/<fgColor\b([^>]*)/.exec(contents)?.[1] || '', 'rgb'),
  );
  const borders = [...field(styles, 'borders').matchAll(/<border\b([^>]*?)(?:\/>|>[\s\S]*?<\/border>)/g)].map(
    ([, attrs]) => ['diagonalUp', 'diagonalDown'].some((name) => /^(1|true)$/.test(attribute(attrs, name))),
  );
  const appearance = [...field(styles, 'cellXfs').matchAll(/<xf\b([^>]*)>/g)].map(([, attrs]) => ({
    green: /00b050$/i.test(fills[Number(attribute(attrs, 'fillId'))] || ''),
    crossed: !!borders[Number(attribute(attrs, 'borderId'))],
  }));
  const links = new Map(
    [...xml('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)\/?>/g)].map(([, attrs]) => [
      attribute(attrs, 'Id'),
      attribute(attrs, 'Target'),
    ]),
  );
  const shared = [...xml('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(([, value]) =>
    strings(value),
  );
  const sheets = new Map();
  for (const [, attrs] of book.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const target = links.get(attribute(attrs, 'r:id'));
    if (!target) continue;
    const path = target.startsWith('/') ? target.slice(1) : posix.normalize('xl/' + target);
    if (!path.startsWith('xl/worksheets/')) continue;
    const rows = [];
    for (const [, meta, data] of xml(path).matchAll(/<row\b([^>]*?)(?<!\/)>([\s\S]*?)<\/row>/g)) {
      const row = {
        number: Number(attribute(meta, 'r')),
        hidden: attribute(meta, 'hidden') === '1',
        cells: {},
      };
      for (const [, cellMeta, body] of data.matchAll(/<c\b([^>]*?)(?<!\/)>([\s\S]*?)<\/c>/g)) {
        const ref = attribute(cellMeta, 'r');
        const column = /^[A-Z]+/.exec(ref)?.[0];
        if (!column) continue;
        const type = attribute(cellMeta, 't');
        const value = field(body, 'v');
        row.cells[column] = {
          value: type === 'inlineStr' ? strings(body) : type === 's' ? shared[Number(value)] || '' : value,
          formula: field(body, 'f'),
          style: attribute(cellMeta, 's'),
          ...appearance[Number(attribute(cellMeta, 's'))],
        };
      }
      rows.push(row);
    }
    sheets.set(attribute(attrs, 'name'), rows);
  }
  return { sheets, date1904: /<workbookPr\b[^>]*\bdate1904="(?:1|true)"/.test(book) };
}
