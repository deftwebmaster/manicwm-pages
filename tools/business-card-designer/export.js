import { validateProject, textValue } from './model.js';
import { artworkBounds, drawCard, geometry, ICON_PATHS, loadArtwork, loadImage, textMetrics, textTile } from './render.js';
import { contrast, decodeQR, finderContrast, hasQuietZone, qrMatrix, qrPayload, qrPlacement, sourceCanvas } from './qr.js';
import { SimpleZip, crc32 } from './binary.js';

const encode = text => new TextEncoder().encode(text);
const titleCase = value => value[0].toUpperCase() + value.slice(1);
const isQR = item => item.type === 'qr' || item.type === 'qrImage';

export function filename(project) {
  const slug = project.info.business.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 65).replace(/-$/, '');
  return slug ? `${slug}-card` : 'cardcraft-card';
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { download: name, href: url });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function importProject(file) {
  if (file.size > 37e6) throw new Error('Project files must be under 37 MB.');
  let parsed;
  try { parsed = JSON.parse(await file.text()); }
  catch { throw new Error('This file does not contain valid JSON.'); }
  const project = validateProject(parsed);
  await Promise.all(Object.values(project.assets).map(async asset => {
    const image = await loadImage(asset.src);
    if (image.naturalWidth !== asset.width || image.naturalHeight !== asset.height) {
      throw new Error('An image does not match its saved dimensions.');
    }
  }));
  return project;
}

export function saveProject(project) {
  download(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }), `${filename(project)}.cardcraft.json`);
}

export function layoutChecks(project, options, art, geo) {
  const results = [];
  const issue = (level, message) => results.push({ level, message });
  if (art.missingFonts.length) issue('warning', 'A required font could not load. The artwork will use browser fallback glyphs.');
  if (art.missingImages.length) issue('error', 'An image could not be opened. Replace or delete it before exporting.');
  if (geo.px < 1 || geo.py < 1 || Math.abs(geo.px - geo.width * options.dpi / 100) > .51 ||
    Math.abs(geo.py - geo.height * options.dpi / 100) > .51) issue('error', 'The requested output dimensions are inconsistent.');
  for (const side of options.sides) {
    const prefix = titleCase(side) + ' · ';
    const items = project.sides[side].elements;
    // Side backgrounds are solid fills drawn to the outer edge of every export.
    // A decorative element crossing trim should also reach the outer bleed edge.
    for (const item of items) {
      const label = item.type === 'text' ? (textValue(item, project).slice(0, 36) || 'Empty text') :
        isQR(item) ? 'QR code' : item.type === 'image' ? 'Image' : item.type === 'icon' ? 'Contact icon' : 'Shape';
      const name = prefix + label;
      const { left, top, right, bottom } = artworkBounds(item, project);
      if (item.decorative && geo.edge &&
        ((left < 0 && left > -geo.edge) || (top < 0 && top > -geo.edge) ||
        (right > geo.w && right < geo.w + geo.edge) || (bottom > geo.h && bottom < geo.h + geo.edge))) {
        issue('warning', `${name} crosses trim and may leave a sliver at the cut. Extend it through the bleed.`);
      }
      if (!item.decorative && ['text', 'image', 'qr', 'qrImage', 'icon'].includes(item.type) &&
        (left < project.safe || top < project.safe || right > geo.w - project.safe || bottom > geo.h - project.safe)) {
        issue('warning', `${name} extends beyond the safe area.`);
      }
      if (item.type === 'text' && textValue(item, project).trim() && textMetrics(item, project).size * .72 < 7) {
        issue('warning', `${name} uses type under 7 pt.`);
      }
      if (item.type === 'image' || item.type === 'qrImage') {
        const asset = project.assets[item.asset];
        const ppi = Math.floor(Math.min(asset.width / item.w, asset.height / item.h) * 100);
        if (ppi < 300) issue('warning', `${name} prints at about ${ppi} PPI at this size.`);
      }
      if (item.type === 'qr') {
        if (contrast(item.fg, item.bg) < 4.5) issue('warning', `${name} has low foreground/background contrast.`);
        else if (contrast(item.fg, '#000000') > contrast(item.bg, '#000000')) {
          issue('warning', `${name} uses light modules on a dark background. Some scanners expect a dark code on a light field.`);
        }
        try {
          const matrix = qrMatrix(qrPayload(item, project.info));
          const modules = matrix.length + 8;
          if (qrPlacement(item, matrix, geo.sx, geo.sy, 0, 0).step < 1) {
            issue('error', `${name} is too small to render whole modules at this resolution.`);
          }
          if (item.w < 75 || item.w / modules < 1.4) issue('warning', `${name} may be difficult to scan at its printed size.`);
        } catch (error) { issue('error', `${name}: ${error.message}`); }
      }
      if (item.type === 'qrImage' && item.w < 75) issue('warning', `${name} may be difficult to scan at its printed size.`);
    }
  }
  return results;
}

async function scanArtwork(project, side, canvas, geo, art, results) {
  const items = project.sides[side].elements.filter(isQR);
  for (const [i, item] of items.entries()) {
    const label = `${titleCase(side)} · QR ${i + 1}`;
    const x = (item.x + geo.edge) * geo.sx;
    const y = (item.y + geo.edge) * geo.sy;
    const width = item.w * Math.min(geo.sx, geo.sy);
    const left = Math.max(0, Math.min(canvas.width, Math.floor(x - width / 2 - 3)));
    const top = Math.max(0, Math.min(canvas.height, Math.floor(y - width / 2 - 3)));
    const right = Math.max(0, Math.min(canvas.width, Math.ceil(x + width / 2 + 3)));
    const bottom = Math.max(0, Math.min(canvas.height, Math.ceil(y + width / 2 + 3)));
    try {
      let expected;
      if (item.type === 'qr') {
        expected = qrPayload(item, project.info);
      } else {
        const original = sourceCanvas(art.images.get(item.asset));
        const source = await decodeQR(original, [0, 0, original.width, original.height]);
        expected = source?.data;
        if (source && !hasQuietZone(original, source)) results.push({
          level: 'warning', message: `${label} may lack a clear four-module quiet zone in the source image.`
        });
        if (source && finderContrast(original, source) < 4.5) results.push({
          level: 'warning', message: `${label} has low contrast in the uploaded image.`
        });
      }
      const area = [left, top, right - left, bottom - top];
      const rendered = right > left && bottom > top ? await decodeQR(canvas, area) : null;
      if (item.type === 'qr' && rendered && !hasQuietZone(canvas, rendered, area)) results.push({
        level: 'warning', message: `${label} may have an interrupted quiet zone in the rendered artwork.`
      });
      if (!rendered || (expected !== undefined && rendered.data !== expected)) {
        results.push({ level: 'warning', message: `${label} did not decode as expected in the rendered artwork.` });
      } else if (expected === undefined) {
        results.push({ level: 'warning', message: `${label} decoded in the artwork. Compare the result with your original code on a phone.` });
      } else {
        results.push({ level: 'pass', message: `${label} decoded successfully in the rendered artwork.` });
      }
    } catch {
      results.push({ level: 'warning', message: `${label} could not be checked by the browser decoder.` });
    }
  }
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image encoding failed.')), type, quality));
}

async function resolutionMetadata(blob, dpi) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (blob.type === 'image/jpeg') {
    const density = new Uint8Array([0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0]);
    const hasJfif = bytes[2] === 0xff && bytes[3] === 0xe0 && String.fromCharCode(...bytes.slice(6, 11)) === 'JFIF\0';
    if (hasJfif) {
      bytes.set(density.subarray(11, 16), 13);
      return new Blob([bytes], { type: blob.type });
    }
    return new Blob([bytes.subarray(0, 2), density, bytes.subarray(2)], { type: blob.type });
  }
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const pixelsPerMeter = Math.round(dpi / .0254);
  view.setUint32(0, 9);
  chunk.set(encode('pHYs'), 4);
  view.setUint32(8, pixelsPerMeter);
  view.setUint32(12, pixelsPerMeter);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  const parts = [bytes.subarray(0, 33), chunk];
  const source = new DataView(bytes.buffer);
  for (let offset = 33; offset + 12 <= bytes.length;) {
    const length = source.getUint32(offset) + 12;
    if (String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)) !== 'pHYs') {
      parts.push(bytes.subarray(offset, offset + length));
    }
    offset += length;
  }
  return new Blob(parts, { type: blob.type });
}

function svgArtwork(project, side, geo, dpi) {
  const { edge, width, height } = geo;
  const number = n => Number(n.toFixed(7));
  const items = project.sides[side].elements.map((item, index) => {
    const { w, h } = item;
    const rect = `x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}"`;
    const fill = `fill="${item.fill || 'none'}" stroke="${item.stroke || 'none'}" stroke-width="${item.strokeWidth || 0}"`;
    const wrap = body => `<g transform="translate(${item.x} ${item.y}) rotate(${item.rotation})" opacity="${item.opacity}">${body}</g>`;
    switch (item.type) {
      case 'text': {
        const tile = textTile(project, item, dpi / 100);
        return wrap(`<image href="${tile.src}" x="${tile.x}" y="${tile.y}" width="${tile.w}" height="${tile.h}"/>`);
      }
      case 'rect': case 'line':
        return wrap(`<rect ${rect} rx="${Math.min(item.radius || 0, w / 2, h / 2)}" ${fill}/>`);
      case 'ellipse':
        return wrap(`<ellipse rx="${w / 2}" ry="${h / 2}" ${fill}/>`);
      case 'triangle':
        return wrap(`<path d="M0 ${-h / 2}L${w / 2} ${h / 2}H${-w / 2}Z" ${fill}/>`);
      case 'icon':
        return wrap(`<path transform="translate(${-w / 2} ${-h / 2}) scale(${w / 24} ${h / 24})" d="${ICON_PATHS[item.icon]}" fill="none" stroke="${item.color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`);
      case 'qr': {
        const matrix = qrMatrix(qrPayload(item, project.info));
        const total = matrix.length + 8;
        const path = matrix.flatMap((row, y) => row.map((dark, x) => dark ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('');
        const x = (item.x + edge) * geo.sx;
        const y = (item.y + edge) * geo.sy;
        const { left, top, step } = qrPlacement(item, matrix, geo.sx, geo.sy, x, y);
        const placement = `translate(${left / geo.sx - edge} ${top / geo.sy - edge}) scale(${step / Math.min(geo.sx, geo.sy)})`;
        return `<g transform="${placement}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${item.bg}"/><path d="${path}" fill="${item.fg}"/></g>`;
      }
      default: {
        const clip = item.radius ? `<clipPath id="image-${index}"><rect ${rect} rx="${Math.min(item.radius, w / 2, h / 2)}"/></clipPath>` : '';
        const style = item.type === 'qrImage' ? ' style="image-rendering:pixelated"' : '';
        return wrap(`${clip}<image href="${project.assets[item.asset].src}" ${rect} preserveAspectRatio="${item.brandLogo ? 'xMidYMid meet' : 'none'}"${style}${clip ? ` clip-path="url(#image-${index})"` : ''}/>`);
      }
    }
  });
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${number(width / 100)}in" height="${number(height / 100)}in" viewBox="${-edge} ${-edge} ${width} ${height}" overflow="hidden"><rect x="${-edge}" y="${-edge}" width="${width}" height="${height}" fill="${project.sides[side].background}"/>`, ...items, '</svg>'], { type: 'image/svg+xml' });
}

async function reOpenArtwork(blob, geo) {
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadImage(url);
    const canvas = Object.assign(document.createElement('canvas'), { width: geo.px, height: geo.py });
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(image, 0, 0, geo.px, geo.py);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

async function rgbStream(canvas) {
  const { width, height } = canvas;
  const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    rgb[j++] = rgba[i];
    rgb[j++] = rgba[i + 1];
    rgb[j++] = rgba[i + 2];
  }
  if (typeof CompressionStream === 'undefined') return { bytes: rgb, filter: '' };
  const stream = new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'));
  return { bytes: new Uint8Array(await new Response(stream).arrayBuffer()), filter: '/Filter /FlateDecode' };
}

async function pdfArtwork(canvases, geo, marks) {
  const parts = [];
  const addresses = [0];
  let offset = 0;
  function append(data) {
    const bytes = typeof data === 'string' ? encode(data) : data;
    parts.push(bytes);
    offset += bytes.length;
  }
  function object(id, ...data) {
    addresses[id] = offset;
    append(`${id} 0 obj\n`);
    data.forEach(append);
    append('\nendobj\n');
  }
  const pt = number => Number(number.toFixed(7));
  const pad = marks ? 14.4 : 0;
  const width = pt(geo.width * .72);
  const height = pt(geo.height * .72);
  const pageW = pt(width + 2 * pad);
  const pageH = pt(height + 2 * pad);
  const trim = pt(pad + geo.edge * .72);
  const crop = marks ? [0, 0, pageW, pageH] : [pad, pad, pageW, pageH];
  const bleed = [pad, pad, pt(width + pad), pt(height + pad)];
  const finish = [trim, trim, pt(pageW - trim), pt(pageH - trim)];
  append('%PDF-1.4\n%âãÏÓ\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${canvases.length} /Kids [${canvases.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (const [i, canvas] of canvases.entries()) {
    const page = 3 + i * 3;
    const { bytes, filter } = await rgbStream(canvas);
    let commands = `q ${width} 0 0 ${height} ${pad} ${pad} cm /Card Do Q\n`;
    if (marks) {
      const strokes = [];
      for (const x of [finish[0], finish[2]]) {
        strokes.push([x, 2, x, pad - 2], [x, height + pad + 2, x, pageH - 2]);
      }
      for (const y of [finish[1], finish[3]]) {
        strokes.push([2, y, pad - 2, y], [width + pad + 2, y, pageW - 2, y]);
      }
      commands += '0 G .25 w\n' + strokes.map(([x, y, endX, endY]) => `${x} ${y} m ${endX} ${endY} l S\n`).join('');
    }
    object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /CropBox [${crop.join(' ')}] /BleedBox [${bleed.join(' ')}] /TrimBox [${finish.join(' ')}] /Resources << /XObject << /Card ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`);
    object(page + 1, `<< /Type /XObject /Subtype /Image /Width ${geo.px} /Height ${geo.py} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate false ${filter} /Length ${bytes.length} >>\nstream\n`, bytes, '\nendstream');
    object(page + 2, `<< /Length ${encode(commands).length} >>\nstream\n`, commands, 'endstream');
  }
  const xref = offset;
  append(`xref\n0 ${addresses.length}\n0000000000 65535 f \n`);
  for (const address of addresses.slice(1)) append(`${String(address).padStart(10, '0')} 00000 n \n`);
  append(`trailer\n<< /Size ${addresses.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function prepareExport(project, options) {
  validateProject(project);
  const geo = geometry(project, options.dpi, options.bleed);
  const art = await loadArtwork(project, options.sides);
  const results = layoutChecks(project, options, art, geo);
  if (results.some(check => check.level === 'error')) return { results };
  const canvases = [];
  const files = [];
  const base = filename(project);
  const format = options.format === 'zip' ? options.zipFormat : options.format;
  for (const side of options.sides) {
    const canvas = document.createElement('canvas');
    drawCard(canvas, project, side, geo, art.images);
    if (format === 'pdf') {
      canvases.push(canvas);
      await scanArtwork(project, side, canvas, geo, art, results);
    } else {
      const blob = format === 'svg' ? svgArtwork(project, side, geo, options.dpi) :
        await resolutionMetadata(await canvasBlob(canvas, format === 'jpg' ? 'image/jpeg' : 'image/png', .98), options.dpi);
      if (project.sides[side].elements.some(isQR)) {
        try {
          const actual = await reOpenArtwork(blob, geo);
          await scanArtwork(project, side, actual, geo, art, results);
        } catch {
          results.push({ level: 'warning', message: `${titleCase(side)} · QR validation could not reopen the exported image.` });
        }
      }
      files.push({ blob, name: `${base}-${side}.${format}` });
    }
  }
  if (format === 'pdf') {
    const suffix = options.sides.length === 2 ? 'print' : `${options.sides[0]}-print`;
    return { results, name: `${base}-${suffix}.pdf`, blob: await pdfArtwork(canvases, geo, options.marks) };
  }
  if (options.format === 'zip' || files.length > 1) {
    const zip = new SimpleZip();
    for (const file of files) await zip.addFile(file.name, file.blob);
    return { results, name: `${base}-${options.sides.length === 2 ? 'front-back' : options.sides[0]}.zip`, blob: zip.generateBlob() };
  }
  return { results, ...files[0] };
}
