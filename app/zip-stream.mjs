import fs from 'node:fs';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export async function crc32File(file) {
  let c = 0xffffffff;
  for await (const chunk of fs.createReadStream(file))
    for (const b of chunk) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zipLocalHeader(name, dataSize, crc) {
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(0, 6);
  h.writeUInt16LE(0, 8);
  h.writeUInt16LE(0, 10);
  h.writeUInt16LE(0, 12);
  h.writeUInt32LE(crc, 14);
  h.writeUInt32LE(dataSize, 18);
  h.writeUInt32LE(dataSize, 22);
  h.writeUInt16LE(name.length, 26);
  h.writeUInt16LE(0, 28);
  return h;
}
function zipCentralHeader(name, dataSize, crc, offset) {
  const h = Buffer.alloc(46);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(20, 6);
  h.writeUInt16LE(0, 8);
  h.writeUInt16LE(0, 10);
  h.writeUInt16LE(0, 12);
  h.writeUInt16LE(0, 14);
  h.writeUInt32LE(crc, 16);
  h.writeUInt32LE(dataSize, 20);
  h.writeUInt32LE(dataSize, 24);
  h.writeUInt16LE(name.length, 28);
  h.writeUInt16LE(0, 30);
  h.writeUInt16LE(0, 32);
  h.writeUInt16LE(0, 34);
  h.writeUInt16LE(0, 36);
  h.writeUInt32LE(0, 38);
  h.writeUInt32LE(offset, 42);
  return h;
}
async function writeResponseChunk(res, chunk) {
  if (res.write(chunk)) return;
  await new Promise((resolve, reject) => {
    const done = () => {
        res.off('error', fail);
        resolve();
      },
      fail = (e) => {
        res.off('drain', done);
        reject(e);
      };
    res.once('drain', done);
    res.once('error', fail);
  });
}
export async function streamZipFiles(res, entries, downloadName) {
  let offset = 0;
  const central = [];
  for (const e of entries) {
    e.nameBuf = Buffer.from(e.name, 'utf8');
    e.offset = offset;
    offset += 30 + e.nameBuf.length + e.size;
    central.push(zipCentralHeader(e.nameBuf, e.size, e.crc, e.offset), e.nameBuf);
  }
  const centralBuf = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  const totalLength = offset + centralBuf.length + end.length;
  res.writeHead(200, {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${downloadName}"`,
    'Cache-Control': 'no-store',
    'Content-Length': totalLength,
  });
  for (const e of entries) {
    await writeResponseChunk(res, zipLocalHeader(e.nameBuf, e.size, e.crc));
    await writeResponseChunk(res, e.nameBuf);
    if (e.buffer) await writeResponseChunk(res, e.buffer);
    else for await (const chunk of fs.createReadStream(e.full)) await writeResponseChunk(res, chunk);
  }
  await writeResponseChunk(res, centralBuf);
  res.end(end);
}

export function zipBuffers(files) {
  let offset = 0;
  const chunks = [];
  const central = [];
  for (const [name, contents] of files) {
    const filename = Buffer.from(name);
    const data = Buffer.from(contents);
    const crc = crc32(data);
    chunks.push(zipLocalHeader(filename, data.length, crc), filename, data);
    central.push(zipCentralHeader(filename, data.length, crc, offset), filename);
    offset += 30 + filename.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}
