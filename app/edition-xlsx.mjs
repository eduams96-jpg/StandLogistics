import { zipBuffers } from './zip-stream.mjs';

export const escapeXml = (value) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c],
    );
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships';

function worksheet(rows) {
  return (
    '<worksheet xmlns="' +
    spreadsheet +
    '"><sheetData>' +
    rows
      .map(
        (row, i) =>
          '<row r="' +
          (i + 1) +
          '">' +
          row
            .map((value, j) => {
              const ref = String.fromCharCode(65 + j) + (i + 1);
              if (value == null) return '<c r="' + ref + '"/>';
              if (typeof value === 'number' && Number.isFinite(value))
                return '<c r="' + ref + '"><v>' + value + '</v></c>';
              return (
                '<c r="' +
                ref +
                '" t="inlineStr"><is><t xml:space="preserve">' +
                escapeXml(value) +
                '</t></is></c>'
              );
            })
            .join('') +
          '</row>',
      )
      .join('') +
    '</sheetData></worksheet>'
  );
}

export function createWorkbook(sheets) {
  const parts = sheets.map(([name, rows], index) => ({
    id: index + 1,
    name: escapeXml(name),
    path: 'worksheets/sheet' + (index + 1) + '.xml',
    rows,
  }));
  const overrides = parts.map(
    ({ path }) =>
      '<Override PartName="/xl/' +
      path +
      '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
  );
  return zipBuffers([
    [
      '[Content_Types].xml',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        overrides.join('') +
        '</Types>',
    ],
    [
      '_rels/.rels',
      '<Relationships xmlns="' +
        packageRel +
        '"><Relationship Id="rId1" Type="' +
        office +
        '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ],
    [
      'xl/workbook.xml',
      '<workbook xmlns="' +
        spreadsheet +
        '" xmlns:r="' +
        office +
        '"><sheets>' +
        parts
          .map(({ id, name }) => '<sheet name="' + name + '" sheetId="' + id + '" r:id="rId' + id + '"/>')
          .join('') +
        '</sheets></workbook>',
    ],
    [
      'xl/_rels/workbook.xml.rels',
      '<Relationships xmlns="' +
        packageRel +
        '">' +
        parts
          .map(
            ({ id, path }) =>
              '<Relationship Id="rId' + id + '" Type="' + office + '/worksheet" Target="' + path + '"/>',
          )
          .join('') +
        '</Relationships>',
    ],
    ...parts.map(({ path, rows }) => ['xl/' + path, worksheet(rows)]),
  ]);
}

export function budgetWorkbook({ reference, rows, freight }) {
  return createWorkbook([
    [
      'Referência',
      [
        ['Edição', reference.name],
        ['Data', reference.date],
        ['Fonte', reference.source],
        ['Data do fecho', reference.closedAt],
        ['Orçamento', reference.budget],
        ['Adjudicado', reference.awarded],
        ['Gasto', reference.spent],
        ['Faturado', reference.invoiced],
        ['Pago', reference.paid],
      ],
    ],
    [
      'Rubricas',
      [
        [
          'Rubrica',
          'Descrição',
          'Fornecedor',
          'Quantidade',
          'Unidade',
          'Custo unitário',
          'Tipo de valor',
          'Montante',
          'Observações',
        ],
        ...rows,
      ],
    ],
    [
      'Cotações de frete',
      [['Transportadora', 'Modalidade', 'LDM', 'Ida', 'Volta', 'Total', 'Estado'], ...freight],
    ],
  ]);
}
