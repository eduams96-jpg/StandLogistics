export function csvText(value) {
  const text = String(value ?? '');
  return /^[=+\-@]/u.test(text.trimStart()) || /^[\t\r\n]/u.test(text) ? "'" + text : text;
}
