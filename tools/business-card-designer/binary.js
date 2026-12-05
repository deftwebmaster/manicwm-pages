// Store-only ZIP writer adapted from Favicon Forge. PNG density chunks use the same CRC-32.
export class SimpleZip {
  constructor() {
    this.entries = [];
  }

  async addFile(name, data) {
    const bytes = await toZipBytes(data);
    this.entries.push({
      name,
      bytes,
      crc: crc32(bytes),
      date: new Date(),
    });
  }

  generateBlob() {
    const fileRecords = [];
    const centralRecords = [];
    let offset = 0;

    this.entries.forEach((entry) => {
      const encodedName = new TextEncoder().encode(entry.name);
      const local = createLocalHeader(entry, encodedName);
      fileRecords.push(local, encodedName, entry.bytes);
      centralRecords.push({ entry, encodedName, offset });
      offset += local.length + encodedName.length + entry.bytes.length;
    });

    const centralOffset = offset;
    const centralChunks = centralRecords.map(record => createCentralHeader(record.entry, record.encodedName, record.offset));
    const centralSize = centralChunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const end = createEndRecord(this.entries.length, centralSize, centralOffset);

    return new Blob([...fileRecords, ...centralChunks, end], { type: 'application/zip' });
  }
}

async function toZipBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new TextEncoder().encode(String(data));
}

function createLocalHeader(entry, encodedName) {
  const header = new Uint8Array(30);
  const view = new DataView(header.buffer);
  const { time, date } = toDosDateTime(entry.date);

  view.setUint32(0, 0x04034b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, time, true);
  view.setUint16(12, date, true);
  view.setUint32(14, entry.crc, true);
  view.setUint32(18, entry.bytes.length, true);
  view.setUint32(22, entry.bytes.length, true);
  view.setUint16(26, encodedName.length, true);
  view.setUint16(28, 0, true);

  return header;
}

function createCentralHeader(entry, encodedName, localOffset) {
  const header = new Uint8Array(46 + encodedName.length);
  const view = new DataView(header.buffer);
  const { time, date } = toDosDateTime(entry.date);

  view.setUint32(0, 0x02014b50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, time, true);
  view.setUint16(14, date, true);
  view.setUint32(16, entry.crc, true);
  view.setUint32(20, entry.bytes.length, true);
  view.setUint32(24, entry.bytes.length, true);
  view.setUint16(28, encodedName.length, true);
  view.setUint16(30, 0, true);
  view.setUint16(32, 0, true);
  view.setUint16(34, 0, true);
  view.setUint16(36, 0, true);
  view.setUint32(38, 0, true);
  view.setUint32(42, localOffset, true);
  header.set(encodedName, 46);

  return header;
}

function createEndRecord(entryCount, centralSize, centralOffset) {
  const header = new Uint8Array(22);
  const view = new DataView(header.buffer);

  view.setUint32(0, 0x06054b50, true);
  view.setUint16(4, 0, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, entryCount, true);
  view.setUint16(10, entryCount, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, centralOffset, true);
  view.setUint16(20, 0, true);

  return header;
}

function toDosDateTime(date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, date: dosDate };
}

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();
