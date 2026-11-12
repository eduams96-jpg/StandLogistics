// Onde estão os dados reais: --data <pasta>, STAND_DATA_DIR, a instalação
// (%LOCALAPPDATA%\Stand Logistics\data) e por fim ./data. Sem dependências: usado pelo release.mjs.
import fs from 'node:fs';
import path from 'node:path';

export const DB_FILE = 'stand-logistics.db';

export function realDataDir(root, argv = process.argv) {
  const i = argv.indexOf('--data');
  if (i > 0) return path.resolve(argv[i + 1]);
  if (process.env.STAND_DATA_DIR) return path.resolve(process.env.STAND_DATA_DIR);
  const installed = path.join(process.env.LOCALAPPDATA || '', 'Stand Logistics', 'data');
  if (process.env.LOCALAPPDATA && fs.existsSync(path.join(installed, DB_FILE))) return installed;
  return path.join(root, 'data');
}

export const hasRealDb = (dir) => fs.existsSync(path.join(dir, DB_FILE));
