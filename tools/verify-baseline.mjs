// Compara o código-fonte com o conteúdo de um pacote .slupdate publicado.
//   node tools/verify-baseline.mjs <caminho.slupdate>
// Sai com código 1 se algum ficheiro do pacote for diferente ou estiver em falta.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pkgPath = process.argv[2];
if (!pkgPath) throw Error('Uso: node tools/verify-baseline.mjs <caminho.slupdate>');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
const problems = [];
for (const file of pkg.files) {
  const local = path.join(root, file.path);
  if (!fs.existsSync(local)) problems.push(`EM FALTA: ${file.path}`);
  else if (fs.readFileSync(local).toString('base64') !== file.dataBase64)
    problems.push(`DIFERENTE: ${file.path}`);
}

if (problems.length) {
  console.log(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`IGUAL: ${pkg.files.length} ficheiros`);
}
