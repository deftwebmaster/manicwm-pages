export const SIDES = ['front', 'back'];
export const FORMATS = {
  us: { label: 'US Standard', inches: [3.5, 2], display: '3.5 × 2 in' },
  eu: { label: 'European Standard', inches: [85 / 25.4, 55 / 25.4], display: '85 × 55 mm' },
  uk: { label: 'UK Standard', inches: [85 / 25.4, 55 / 25.4], display: '85 × 55 mm' },
  square: { label: 'Square', inches: [2.5, 2.5], display: '2.5 × 2.5 in' }
};
export const FONTS = ['Syne', 'DM Sans', 'Lora', 'Barlow Condensed', 'JetBrains Mono'];
export const INFO = {
  business: 'Business name', name: 'Personal name', role: 'Job title', tagline: 'Tagline',
  phone: 'Phone', email: 'Email', website: 'Website', address: 'Address', social: 'Social handle'
};
export const ICONS = { phone: 'Phone', email: 'Email', website: 'Website', address: 'Location' };
export const QR_TYPES = { url: 'Website URL', digital: 'Digital business card URL', vcard: 'vCard contact', email: 'Email address', phone: 'Phone number', text: 'Custom text' };
export const SAMPLE = {
  business: 'Northline Studio', name: 'Alex Morgan', role: 'Creative Director',
  tagline: 'Design with direction', phone: '(202) 555-0147', email: 'alex@northline.example',
  website: 'northline.example', address: '100 Example Way', social: '@northlinestudio'
};
export const DEFAULT_BRAND = {
  primary: '#f1f7f6', secondary: '#a3bec0', accent: '#83e5d2', background: '#11282f',
  heading: 'Syne', body: 'DM Sans', logo: null
};
export const integer = (n, min, max) => Math.round(clamp(n, min, max));
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const id = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
export const copy = value => structuredClone(value);
export const dimensions = ({ format, orientation }) => {
  const [long, short] = FORMATS[format].inches.map(inches => inches * 100);
  return orientation === 'portrait' ? { w: short, h: long } : { w: long, h: short };
};
export const blankSide = (background = '#ffffff') => ({ background, elements: [] });
export function newProject() {
  return {
    version: 1, format: 'us', orientation: 'landscape', bleed: 12.5, safe: 12.5,
    info: { ...SAMPLE }, brand: { ...DEFAULT_BRAND }, assets: {},
    sides: { front: blankSide(), back: blankSide() }
  };
}

export function element(type, properties = {}) {
  const base = { id: id(), type, x: 175, y: 100, w: 70, h: 45, rotation: 0, opacity: 1, locked: false };
  const defaults = {
    text: { text: 'Your text', font: 'DM Sans', size: 15, weight: 500, color: '#ffffff', align: 'left', spacing: 0, leading: 1.25 },
    rect: { fill: '#83e5d2', stroke: null, strokeWidth: 1, radius: 0 },
    ellipse: { fill: '#83e5d2', stroke: null, strokeWidth: 1 },
    line: { w: 70, h: 2, fill: '#83e5d2' },
    triangle: { fill: '#83e5d2', stroke: null, strokeWidth: 1 },
    image: { radius: 0 },
    qr: { w: 85, h: 85, mode: 'url', value: 'https://example.com/', fg: '#101114', bg: '#ffffff' },
    qrImage: { w: 85, h: 85 },
    icon: { w: 15, h: 15, icon: 'email', color: '#ffffff' }
  };
  return { ...base, ...defaults[type], ...properties };
}

export function textValue(item, project) {
  const value = item.field ? project.info[item.field] : item.text;
  return item.upper ? value.toUpperCase() : value;
}

export function changeFormat(project, format, orientation) {
  const before = dimensions(project);
  project.format = format;
  project.orientation = orientation;
  const after = dimensions(project);
  const scaleX = after.w / before.w;
  const scaleY = after.h / before.h;
  const scale = Math.min(after.w, after.h) / Math.min(before.w, before.h);
  for (const side of Object.values(project.sides)) {
    for (const item of side.elements) {
      const stretch = ['rect', 'triangle', 'line'].includes(item.type) && item.decorative;
      item.x = clamp(item.x * scaleX, -4000, 4000);
      item.y = clamp(item.y * scaleY, -4000, 4000);
      item.w = clamp(item.w * (stretch || item.type === 'text' ? scaleX : scale), .01, 4000);
      item.h = clamp(item.h * (stretch ? scaleY : scale), .01, 4000);
      for (const [key, min, max] of [['size', 1, 400], ['spacing', -20, 40], ['strokeWidth', 0, 60], ['radius', 0, 1000]]) {
        if (typeof item[key] === 'number') item[key] = clamp(item[key] * scale, min, max);
      }
    }
  }
}

export function pruneAssets(project) {
  const used = new Set([project.brand.logo]);
  for (const side of Object.values(project.sides)) {
    for (const item of side.elements) if (item.asset) used.add(item.asset);
  }
  project.assets = Object.fromEntries(Object.entries(project.assets).filter(([asset]) => used.has(asset)));
}

const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const hex = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
const string = (value, max) => typeof value === 'string' && value.length <= max;
const keyOf = (value, object) => typeof value === 'string' && Object.hasOwn(object, value);
const isFont = value => FONTS.includes(value);
const isId = value => typeof value === 'string' && /^[a-f0-9-]{10,50}$/i.test(value);

export function validateProject(data) {
  const require = (condition, message) => { if (!condition) throw new Error(message); };
  require(isRecord(data) && data.version === 1, 'This file is not a supported CardCraft project.');
  require(keyOf(data.format, FORMATS) && ['landscape', 'portrait'].includes(data.orientation) &&
    inRange(data.bleed, 0, 50) && inRange(data.safe, 0, 50), 'The project has invalid card dimensions.');
  require(isRecord(data.info) && Object.keys(INFO).every(key => string(data.info[key], 300)), 'The business information is invalid.');
  const brand = data.brand;
  require(isRecord(brand) && ['primary', 'secondary', 'accent', 'background'].every(key => hex(brand[key])) &&
    isFont(brand.heading) && isFont(brand.body), 'The brand settings are invalid.');
  require(isRecord(data.assets) && Object.keys(data.assets).length <= 60, 'The project has an invalid asset list.');
  for (const [key, asset] of Object.entries(data.assets)) {
    require(isId(key) && isRecord(asset) && string(asset.name, 200) &&
      integer(asset.width, 1, 16000) === asset.width && integer(asset.height, 1, 16000) === asset.height &&
      asset.width * asset.height <= 40e6 && string(asset.src, 14e6) &&
      /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(asset.src), 'The project contains an unsupported image.');
  }
  const hasAsset = key => isId(key) && keyOf(key, data.assets);
  require(assetBudget(data) <= 32e6 &&
    Object.values(data.assets).reduce((sum, asset) => sum + asset.width * asset.height, 0) <= 70e6,
  'The project exceeds its image storage limit.');
  require(brand.logo === null || hasAsset(brand.logo), 'The brand logo is missing.');
  require(isRecord(data.sides), 'The card sides are missing.');
  for (const name of SIDES) {
    const side = data.sides[name];
    require(isRecord(side) && hex(side.background) && Array.isArray(side.elements) &&
      side.elements.length <= 150, 'A card side has invalid artwork.');
    const ids = new Set();
    for (const item of side.elements) {
      require(isRecord(item) && isId(item.id) && !ids.has(item.id) &&
        inRange(item.x, -4000, 4000) && inRange(item.y, -4000, 4000) &&
        inRange(item.w, .01, 4000) && inRange(item.h, .01, 4000) &&
        inRange(item.rotation, -360, 360) && inRange(item.opacity, 0, 1) &&
        typeof item.locked === 'boolean' && (item.decorative === undefined || typeof item.decorative === 'boolean'),
      'An element has invalid position or appearance settings.');
      ids.add(item.id);
      for (const key of ['colorRole', 'strokeRole']) {
        require(item[key] === undefined || item[key] === null ||
          ['primary', 'secondary', 'accent', 'background'].includes(item[key]), 'An element has an invalid brand link.');
      }
      require((item.fill === undefined || item.fill === null || hex(item.fill)) &&
        (item.stroke === undefined || item.stroke === null || hex(item.stroke)) &&
        (item.strokeWidth === undefined || inRange(item.strokeWidth, 0, 60)) &&
        (item.radius === undefined || inRange(item.radius, 0, 1000)) &&
        (item.asset === undefined || hasAsset(item.asset)), 'An element has invalid artwork properties.');
      switch (item.type) {
        case 'text':
          require(string(item.text, 1200) && isFont(item.font) && hex(item.color) &&
            inRange(item.size, 1, 400) && [400, 500, 600, 700, 800].includes(item.weight) &&
            ['left', 'center', 'right'].includes(item.align) && inRange(item.spacing, -20, 40) &&
            inRange(item.leading, .7, 3) && (item.field === undefined || keyOf(item.field, INFO)) &&
            (item.upper === undefined || typeof item.upper === 'boolean') &&
            (item.fontRole === undefined || ['heading', 'body'].includes(item.fontRole)) &&
            (item.maxLines === undefined || [1, 2].includes(item.maxLines)), 'A text element is invalid.');
          break;
        case 'rect': case 'triangle': case 'ellipse':
          require((item.fill === null || hex(item.fill)) && (item.stroke === null || hex(item.stroke)) &&
            inRange(item.strokeWidth, 0, 60), 'A shape is invalid.');
          if (item.type === 'rect') require(inRange(item.radius, 0, 1000), 'A corner radius is invalid.');
          break;
        case 'line':
          require(hex(item.fill), 'A divider is invalid.');
          break;
        case 'image':
          require(hasAsset(item.asset) && inRange(item.radius, 0, 1000) &&
            (item.brandLogo === undefined || typeof item.brandLogo === 'boolean'), 'An image is invalid.');
          break;
        case 'qr':
          require(keyOf(item.mode, QR_TYPES) && string(item.value, 1200) && hex(item.fg) && hex(item.bg) &&
            (item.businessWebsite === undefined || typeof item.businessWebsite === 'boolean'), 'A QR code is invalid.');
          break;
        case 'qrImage':
          require(hasAsset(item.asset) && data.assets[item.asset].width === data.assets[item.asset].height, 'A QR image is missing or is not square.');
          break;
        case 'icon':
          require(keyOf(item.icon, ICONS) && hex(item.color), 'A contact icon is invalid.');
          break;
        default: throw new Error('The project contains an unsupported element.');
      }
      if (item.type === 'qr' || item.type === 'qrImage') {
        require(item.w === item.h && item.rotation === 0 && item.opacity === 1, 'A QR code must remain square, upright and opaque.');
      }
    }
  }
  return data;
}

export function assetBudget(project) {
  return Object.values(project.assets).reduce((length, asset) => length + asset.src.length, 0);
}

export function openDraftStore() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('manicwebmaster-cardcraft', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('The draft database is blocked.'));
    request.onsuccess = () => resolve(request.result);
  });
}

export function draftOperation(db, mode, draft) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('drafts', mode);
    const store = tx.objectStore('drafts');
    const request = mode === 'readonly' ? store.get('last') : store.put(draft, 'last');
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? new Error('Draft transaction was interrupted.'));
  });
}
