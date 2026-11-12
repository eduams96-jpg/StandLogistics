import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import { generateQrMatrix, qrToSvg, formatMissionWhatsAppText } from '../public/modules/qr-share.js';

const root = path.resolve(import.meta.dirname, '..');
const fairProjectUi = fs.readFileSync(path.join(root, 'public', 'modules', 'fair-project-ui.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');

// 1. QR Code Matrix & SVG Generation
const testUrl = 'http://192.168.1.100:3030/field.html?fairId=fair_batimat2026';
const matrix = generateQrMatrix(testUrl);

assert.ok(Array.isArray(matrix), 'Matrix must be an array');
assert.ok(matrix.length >= 21, 'QR matrix size must be at least 21x21');
assert.strictEqual(matrix.length, matrix[0].length, 'QR matrix must be square');

// Verify top-left finder pattern (center is 1, border is 1)
assert.strictEqual(matrix[0][0], 1, 'Top-left finder border must be dark');
assert.strictEqual(matrix[3][3], 1, 'Top-left finder center must be dark');
assert.strictEqual(matrix[1][1], 0, 'Finder inner ring must be light');

// Verify SVG generation
const svg = qrToSvg(matrix, { sizePx: 250 });
assert.ok(svg.includes('<svg'), 'Output must be valid SVG');
assert.ok(svg.includes('</svg>'), 'Output must close SVG tag');
assert.ok(svg.includes('<path d="M'), 'Output must contain path drawing modules');

// 2. WhatsApp Message Formatting
const fair = { name: 'Batimat Paris', venue: 'Paris Expo', city: 'Paris', country: 'França', buildStart: '2026-11-01', eventStart: '2026-11-04' };
const projects = [{ projectName: 'Stand Delta', hall: '4', stand: 'B12', client: 'Delta Corp' }];
const trucks = [{ brand: 'Scania', plate: '44-ZZ-88', driver: 'António Silva' }];
const stays = [{ hotel: 'Ibis Paris Expo', checkin: '2026-10-31', checkout: '2026-11-06', address: 'Rue de Paris 10' }];
const contacts = [{ name: 'Carlos Chefe', role: 'Chefe de Equipa', phone: '+351912345678' }];
const mobileUrl = 'http://192.168.1.100:3030/field.html?fairId=f1';

const waText = formatMissionWhatsAppText({ fair, projects, trucks, stays, contacts, mobileUrl });

assert.ok(waText.includes('*FICHA DE MISSÃO*') && !waText.includes('STAND LOGISTICS'), 'Text must have header without product name');
assert.ok(waText.includes('Batimat Paris'), 'Text must include fair name');
assert.ok(waText.includes('Stand Delta'), 'Text must include stand name');
assert.ok(waText.includes('44-ZZ-88'), 'Text must include truck plate');
assert.ok(waText.includes('Ibis Paris Expo'), 'Text must include hotel');
assert.ok(waText.includes('+351912345678'), 'Text must include emergency contact');
assert.ok(waText.includes(mobileUrl), 'Text must include mobile URL');

// 3. UI Integration
assert.ok(fairProjectUi.includes('fairConnectMobile'), 'fair-project-ui must have fairConnectMobile reference');
assert.ok(fairProjectUi.includes('missionWhatsApp'), 'fair-project-ui must have missionWhatsApp button');
assert.ok(fairProjectUi.includes('qr-share.js'), 'fair-project-ui must import qr-share.js');
assert.ok(!indexHtml.includes('headerQrBtn'), 'index.html must not have removed headerQrBtn');
assert.ok(appJs.includes('headerFieldBtn'), 'app.js must wire headerFieldBtn');

console.log('qr-share smoke: ok');
