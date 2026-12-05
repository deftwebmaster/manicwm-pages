const matrixCache = new Map();
let decoder;

const escapeVCard = value => value.replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/([;,])/g, '\\$1');
export function qrPayload(item, info) {
  const input = item.businessWebsite ? info.website : item.value;
  const value = input.trim();
  switch (item.mode) {
    case 'url': case 'digital': {
      if (!value) throw new Error('Enter a URL for your QR code.');
      const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`);
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Use an HTTP or HTTPS address.');
      return url.href;
    }
    case 'vcard': {
      const name = (info.name || info.business).trim();
      if (!name) throw new Error('Add a name in Business info for your vCard.');
      const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escapeVCard(name)}`];
      const [given, ...family] = name.split(/\s+/);
      lines.push(`N:${escapeVCard(family.join(' '))};${escapeVCard(given)};;;`);
      for (const [field, key] of [['business', 'ORG'], ['role', 'TITLE'], ['phone', 'TEL'], ['email', 'EMAIL'], ['website', 'URL']]) {
        if (info[field].trim()) lines.push(`${key}:${escapeVCard(info[field].trim())}`);
      }
      if (info.address.trim()) lines.push(`ADR:;;${escapeVCard(info.address.trim())};;;;`);
      return [...lines, 'END:VCARD'].join('\r\n');
    }
    case 'email':
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error('Enter an email address for your QR code.');
      return `mailto:${encodeURI(value)}`;
    case 'phone': {
      const phone = value.replace(/[().\s-]/g, '');
      if (!/^\+?\d{3,20}$/.test(phone)) throw new Error('Enter a phone number for your QR code.');
      return `tel:${phone}`;
    }
    default:
      if (!value) throw new Error('Enter text for your QR code.');
      return input;
  }
}

export function qrMatrix(payload) {
  if (matrixCache.has(payload)) return matrixCache.get(payload);
  const bytes = new TextEncoder().encode(payload);
  if (bytes.length > 1500) throw new Error('Shorten the QR content to 1,500 UTF-8 bytes or fewer.');
  // QRCode.js chooses a version and creates its matrix from a byte-mode input.
  // Give it an ASCII byte count, then use standard UTF-8 for non-ASCII payloads.
  const ascii = /^[\x00-\x7f]*$/.test(payload);
  const instance = new window.QRCode(document.createElement('div'), {
    text: ascii ? payload : 'x'.repeat(bytes.length), width: 64, height: 64,
    correctLevel: window.QRCode.CorrectLevel.M
  });
  const model = instance._oQRCode;
  if (!ascii) {
    model.dataList[0].parsedData = Array.from(bytes);
    model.dataCache = null;
    model.make();
  }
  if (matrixCache.size >= 32) matrixCache.delete(matrixCache.keys().next().value);
  matrixCache.set(payload, model.modules);
  return model.modules;
}

export function qrPlacement(item, matrix, sx, sy, x, y) {
  const step = Math.floor(item.w * Math.min(sx, sy) / (matrix.length + 8) + 1e-8);
  const extent = (matrix.length + 8) * step;
  return { step, extent, left: Math.round(x - extent / 2), top: Math.round(y - extent / 2) };
}

export function drawQR(ctx, item, matrix, sx, sy) {
  // Use whole-pixel modules in device space, independent of the artwork transform.
  const { e, f } = ctx.getTransform();
  const { step, extent, left, top } = qrPlacement(item, matrix, sx, sy, e, f);
  if (step < 1) return false;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = item.bg;
  ctx.fillRect(left, top, extent, extent);
  ctx.fillStyle = item.fg;
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) ctx.fillRect(left + (x + 4) * step, top + (y + 4) * step, step, step);
  }));
  ctx.restore();
  return true;
}

export function contrast(first, second) {
  const light = color => color.slice(1).match(/../g).map(hex => parseInt(hex, 16) / 255)
    .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
    .reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);
  const [a, b] = [light(first), light(second)];
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
}

function loadDecoder() {
  decoder ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/jsQR.js', import.meta.url).href;
    script.onload = () => window.jsQR ? resolve(window.jsQR) : reject(new Error('QR decoder unavailable.'));
    script.onerror = () => { decoder = null; script.remove(); reject(new Error('QR decoder unavailable.')); };
    document.head.append(script);
  });
  return decoder;
}

export async function decodeQR(canvas, area) {
  const decode = await loadDecoder();
  const pixels = canvas.getContext('2d').getImageData(...area);
  return decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' });
}

export function sourceCanvas(image, limit = 1200) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, limit / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function hasQuietZone(canvas, decoded, area = [0, 0, canvas.width, canvas.height]) {
  const { topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner } = decoded.location;
  const corners = [topLeftCorner, topRightCorner, bottomRightCorner, bottomLeftCorner];
  const ctx = canvas.getContext('2d');
  const { data: pixels, width, height } = ctx.getImageData(...area);
  const colorAt = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    const offset = (y * width + x) * 4;
    if (pixels[offset + 3] < 250) return null;
    return .2126 * pixels[offset] + .7152 * pixels[offset + 1] + .0722 * pixels[offset + 2];
  };
  const modules = decoded.version * 4 + 17;
  const signedArea = corners.reduce((sum, a, i) => {
    const b = corners[(i + 1) % 4];
    return sum + a.x * b.y - a.y * b.x;
  }, 0);
  const tones = [];
  for (let edge = 0; edge < 4; edge++) {
    const a = corners[edge];
    const b = corners[(edge + 1) % 4];
    const dx = (b.x - a.x) / modules;
    const dy = (b.y - a.y) / modules;
    const outward = signedArea > 0 ? 1 : -1;
    for (const distance of [.5, 1.5, 2.5, 3.5, 3.95]) {
      for (let along = .5; along < modules; along++) {
        const tone = colorAt(Math.floor(a.x + dx * along + outward * dy * distance),
          Math.floor(a.y + dy * along - outward * dx * distance));
        if (tone === null) return false;
        tones.push(tone);
      }
    }
  }
  return Math.max(...tones) - Math.min(...tones) < 45;
}

export function finderContrast(canvas, decoded) {
  const { topLeftCorner: tl, topRightCorner: tr, bottomLeftCorner: bl } = decoded.location;
  const moduleCount = decoded.version * 4 + 17;
  const { data, width, height } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  function average(samples) {
    const rgb = [0, 0, 0];
    for (const [x, y] of samples) {
      const px = Math.floor(tl.x + ((tr.x - tl.x) * x + (bl.x - tl.x) * y) / moduleCount);
      const py = Math.floor(tl.y + ((tr.y - tl.y) * x + (bl.y - tl.y) * y) / moduleCount);
      if (px < 0 || py < 0 || px >= width || py >= height) return null;
      const index = (py * width + px) * 4;
      if (data[index + 3] < 250) return null;
      for (let channel = 0; channel < 3; channel++) rgb[channel] += data[index + channel];
    }
    return '#' + rgb.map(sum => Math.round(sum / samples.length).toString(16).padStart(2, '0')).join('');
  }
  // Sample the inner dark square and the surrounding light ring of the top-left finder.
  const dark = average([[2.5, 2.5], [3.5, 3.5], [4.5, 4.5]]);
  const light = average([[1.5, 3.5], [3.5, 1.5], [5.5, 3.5], [3.5, 5.5]]);
  return dark && light ? contrast(dark, light) : Infinity;
}
