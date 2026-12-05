import { dimensions, FONTS, textValue } from './model.js';
import { drawQR, qrMatrix, qrPayload, sourceCanvas } from './qr.js';

const loadedImages = new Map();
const measure = document.createElement('canvas').getContext('2d');
const fontSpec = (item, scale = 1) => `${item.weight} ${item.size * scale}px "${item.font}"`;

export function loadImage(source) {
  if (loadedImages.has(source)) return loadedImages.get(source);
  if (loadedImages.size >= 30) loadedImages.delete(loadedImages.keys().next().value);
  const promise = new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('An image could not be decoded.'));
    image.src = source;
  });
  loadedImages.set(source, promise);
  return promise;
}

export async function loadArtwork(project, names, { allFonts = false } = {}) {
  const items = names.flatMap(name => project.sides[name].elements);
  const specs = new Map();
  for (const item of items) {
    if (item.type === 'text') specs.set(fontSpec(item), (specs.get(fontSpec(item)) ?? '') + textValue(item, project));
  }
  if (allFonts) for (const font of FONTS) for (const weight of [400, 500, 600, 700, 800]) {
    specs.set(`${weight} 16px "${font}"`, 'CardCraft');
  }
  const missingFonts = [];
  await Promise.all([...specs].map(async ([font, sample]) => {
    try {
      const faces = await document.fonts.load(font, 'CardCraft ' + sample);
      if (!faces.length) missingFonts.push(font);
    } catch { missingFonts.push(font); }
  }));
  await document.fonts.ready;
  const images = new Map();
  const missingImages = [];
  await Promise.all([...new Set(items.map(item => item.asset).filter(Boolean))].map(async key => {
    try {
      const asset = project.assets[key];
      const image = await loadImage(asset.src);
      if (image.naturalWidth !== asset.width || image.naturalHeight !== asset.height) throw new Error('Asset dimensions changed.');
      images.set(key, image);
    } catch { missingImages.push(key); }
  }));
  return { images, missingFonts, missingImages };
}

function textWidth(ctx, text, spacing) {
  const chars = [...text];
  if ('letterSpacing' in ctx || !spacing) return ctx.measureText(text).width;
  return chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0) + spacing * Math.max(0, chars.length - 1);
}

function textLines(ctx, text, width, spacing) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(ctx, next, spacing) > width) {
        lines.push(line);
        line = '';
      }
      if (textWidth(ctx, word, spacing) <= width || word === '') {
        line = line ? `${line} ${word}` : word;
      } else {
        for (const char of [...word]) {
          if (line && textWidth(ctx, line + char, spacing) > width) {
            lines.push(line);
            line = '';
          }
          line += char;
        }
      }
    }
    lines.push(line);
  }
  return lines;
}

export function textMetrics(item, project) {
  const text = textValue(item, project);
  let size = item.size;
  const measureLines = () => {
    measure.font = fontSpec({ ...item, size });
    if ('letterSpacing' in measure) measure.letterSpacing = `${item.spacing}px`;
    return textLines(measure, text, item.w, item.spacing);
  };
  let lines = measureLines();
  if (item.maxLines && lines.length > item.maxLines) {
    let low = 1;
    let high = size;
    for (let attempt = 0; attempt < 10; attempt++) {
      size = (low + high) / 2;
      const sample = measureLines();
      if (sample.length <= item.maxLines) low = size;
      else high = size;
    }
    size = low;
    lines = measureLines();
  }
  const font = measure.measureText('Mg');
  const ascent = font.fontBoundingBoxAscent ?? size * .85;
  const descent = font.fontBoundingBoxDescent ?? size * .25;
  const height = ascent + descent + (lines.length - 1) * size * item.leading;
  return { lines, size, height, ascent, widths: lines.map(line => textWidth(measure, line, item.spacing)) };
}

export function box(item, project) {
  return { w: Math.max(1, item.w), h: item.type === 'text' ? textMetrics(item, project).height : item.h };
}

export function artworkBounds(item, project) {
  const { w, h } = box(item, project);
  const angle = item.rotation * Math.PI / 180;
  const xW = Math.cos(angle) * w;
  const xH = Math.sin(angle) * h;
  const yW = Math.sin(angle) * w;
  const yH = Math.cos(angle) * h;
  const border = item.stroke ? item.strokeWidth || 0 : 0;
  const width = (item.type === 'ellipse' ? Math.hypot(xW, xH) : Math.abs(xW) + Math.abs(xH)) + border;
  const height = (item.type === 'ellipse' ? Math.hypot(yW, yH) : Math.abs(yW) + Math.abs(yH)) + border;
  return { left: item.x - width / 2, right: item.x + width / 2, top: item.y - height / 2, bottom: item.y + height / 2 };
}

function drawText(ctx, item, project) {
  const { lines, size, ascent, height, widths } = textMetrics(item, project);
  ctx.font = fontSpec({ ...item, size });
  ctx.fillStyle = item.color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${item.spacing}px`;
  lines.forEach((line, i) => {
    const x = item.align === 'left' ? -item.w / 2 : item.align === 'right' ? item.w / 2 - widths[i] : -widths[i] / 2;
    const y = -height / 2 + ascent + i * size * item.leading;
    if ('letterSpacing' in ctx || !item.spacing) {
      ctx.fillText(line, x, y);
    } else {
      let cursor = x;
      for (const char of [...line]) {
        ctx.fillText(char, cursor, y);
        cursor += ctx.measureText(char).width + item.spacing;
      }
    }
  });
}

export const ICON_PATHS = {
  email: 'M3 5h18v14H3z M3 6l9 7 9-7',
  phone: 'M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a13 13 0 0 1-7-7l2-2z',
  website: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0z M3 12h18 M12 3a4 9 0 1 1 0 18 4 9 0 1 1 0-18z',
  address: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z M14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0z'
};

export function drawElement(ctx, item, project, images, sx, sy, preview = false) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.rotation * Math.PI / 180);
  ctx.globalAlpha = item.opacity;
  const { w, h } = item;
  try {
    if (item.type === 'text') {
      drawText(ctx, item, project);
    } else if (item.type === 'qr') {
      const matrix = qrMatrix(qrPayload(item, project.info));
      if (!drawQR(ctx, item, matrix, sx, sy) && preview) {
        // Small thumbnails can downsample a whole-module intermediate. Exports use direct integer drawing.
        const tile = document.createElement('canvas');
        tile.width = tile.height = matrix.length + 8;
        const tileCtx = tile.getContext('2d');
        tileCtx.translate(tile.width / 2, tile.height / 2);
        drawQR(tileCtx, item, matrix, tile.width / w, tile.height / w);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tile, -w / 2, -h / 2, w, h);
      }
    } else if (item.type === 'image' || item.type === 'qrImage') {
      const image = images.get(item.asset);
      if (image) {
        if (item.type === 'qrImage') {
          const transform = ctx.getTransform();
          const size = Math.max(1, Math.round(w * Math.min(sx, sy)));
          ctx.imageSmoothingEnabled = false;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(image, Math.round(transform.e - size / 2), Math.round(transform.f - size / 2), size, size);
        } else {
          if (item.radius) {
            ctx.beginPath();
            ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(item.radius, w / 2, h / 2));
            ctx.clip();
          }
          const fit = item.brandLogo ? Math.min(w / image.naturalWidth, h / image.naturalHeight) : null;
          const drawW = fit ? image.naturalWidth * fit : w;
          const drawH = fit ? image.naturalHeight * fit : h;
          ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
        }
      }
    } else if (item.type === 'icon') {
      ctx.translate(-w / 2, -h / 2);
      ctx.scale(w / 24, h / 24);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 1.7;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(new Path2D(ICON_PATHS[item.icon]));
    } else {
      ctx.beginPath();
      if (item.type === 'ellipse') {
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else if (item.type === 'triangle') {
        ctx.moveTo(0, -h / 2);
        ctx.lineTo(w / 2, h / 2);
        ctx.lineTo(-w / 2, h / 2);
        ctx.closePath();
      } else {
        ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(item.radius || 0, w / 2, h / 2));
      }
      if (item.fill) {
        ctx.fillStyle = item.fill;
        ctx.fill();
      }
      if (item.stroke && item.strokeWidth) {
        ctx.strokeStyle = item.stroke;
        ctx.lineWidth = item.strokeWidth;
        ctx.stroke();
      }
    }
  } catch (error) {
    if (!preview) throw error;
    ctx.strokeStyle = '#b64b40';
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.fillStyle = '#b64b40';
    ctx.font = '8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Check QR settings', 0, 0);
  } finally {
    ctx.restore();
  }
}

export function geometry(project, dpi, bleed = false) {
  const { w, h } = dimensions(project);
  const edge = bleed ? project.bleed : 0;
  const width = w + 2 * edge;
  const height = h + 2 * edge;
  const px = Math.round(width * dpi / 100);
  const py = Math.round(height * dpi / 100);
  return { w, h, edge, width, height, px, py, sx: px / width, sy: py / height };
}

export function drawCard(canvas, project, side, geo, images = new Map(), preview = false) {
  if (canvas.width !== geo.px) canvas.width = geo.px;
  if (canvas.height !== geo.py) canvas.height = geo.py;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: !preview });
  ctx.setTransform(geo.sx, 0, 0, geo.sy, geo.edge * geo.sx, geo.edge * geo.sy);
  ctx.fillStyle = project.sides[side].background;
  ctx.fillRect(-geo.edge, -geo.edge, geo.width, geo.height);
  for (const item of project.sides[side].elements) {
    drawElement(ctx, item, project, images, geo.sx, geo.sy, preview);
  }
}

export function textTile(project, item, scale) {
  const { w, h } = box(item, project);
  const margin = item.size;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((w + 2 * margin) * scale);
  canvas.height = Math.ceil((h + 2 * margin) * scale);
  if (canvas.width * canvas.height > 36e6) throw new Error('A text layer is too large for SVG export.');
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, (w / 2 + margin) * scale, (h / 2 + margin) * scale);
  drawText(ctx, item, project);
  return { src: canvas.toDataURL(), w: canvas.width / scale, h: canvas.height / scale, x: -w / 2 - margin, y: -h / 2 - margin };
}

export function suggestColors(image) {
  const sample = sourceCanvas(image, 64);
  const values = sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data;
  const groups = new Map();
  for (let i = 0; i < values.length; i += 4) {
    if (values[i + 3] < 200) continue;
    const rgb = [values[i], values[i + 1], values[i + 2]];
    const key = rgb.map(channel => Math.floor(channel / 40)).join(',');
    const group = groups.get(key) ?? { count: 0, sum: [0, 0, 0] };
    group.count++;
    rgb.forEach((channel, index) => { group.sum[index] += channel; });
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 5).map(({ count, sum }) =>
    '#' + sum.map(value => Math.round(value / count).toString(16).padStart(2, '0')).join(''));
}
