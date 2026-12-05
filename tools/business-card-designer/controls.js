import { FONTS, FORMATS, ICONS, INFO, QR_TYPES, textValue } from './model.js';
import { FONT_PAIRS, PALETTES } from './templates.js';

export const $ = selector => document.querySelector(selector);
export const $$ = selector => [...document.querySelectorAll(selector)];
export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const ASSET_TYPES = { image: 'Image', qrImage: 'QR image', qr: 'QR code', rect: 'Rectangle', ellipse: 'Ellipse', triangle: 'Triangle', line: 'Divider', icon: 'Contact icon', text: 'Text' };
const ICONS_UI = {
  folder: 'M3 5h7l2 2h9v12H3z',
  chevron: 'm6 9 6 6 6-6',
  undo: 'M8 6 3 11l5 5M3 11h12a5 5 0 0 1 5 5v2',
  redo: 'm16 6 5 5-5 5m5-5H9a5 5 0 0 0-5 5v2',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  guides: 'M4 4h16v16H4zM12 7v10M7 12h10',
  layout: 'M3 4h18v16H3zM9 4v16',
  sliders: 'M5 3v5m0 4v9M12 3v10m0 4v4M19 3v3m0 4v11M2 8h6m1 9h6m1-7h6',
  close: 'm6 6 12 12M18 6 6 18',
  lock: 'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  unlock: 'M6 10h12v11H6zM8 10V7a4 4 0 0 1 7-2m-3 9v3',
  shield: 'm12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Zm-4 9 3 3 5-6',
  plus: 'M12 5v14M5 12h14'
};

export const icon = name => `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 3 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS_UI[name]}"/></svg>`;
const label = (name, control) => `<label>${name}${control}</label>`;
const input = (name, key, value, options = '') => label(name, `<input data-bind="${key}" value="${escape(value)}" ${options}>`);
const textArea = (name, key, value, max = 1200) => label(name, `<textarea data-bind="${key}" maxlength="${max}">${escape(value)}</textarea>`);
const color = (name, key, value) => input(name, key, value, 'type="color"');
const number = (name, key, value, min, max, step) => input(name, key, Number(value.toFixed(3)), `type="number" min="${min}" max="${max}" step="${step}"`);
const select = (name, key, value, options) => label(name, `<select data-bind="${key}">${options.map(([option, title]) =>
  `<option value="${escape(option)}"${String(value) === String(option) ? ' selected' : ''}>${escape(title)}</option>`).join('')}</select>`);
const choices = values => values.map(value => [value, value]);
const pair = (...fields) => `<div class="form-pair">${fields.join('')}</div>`;
const button = (title, action, attrs = '') => `<button type="button" data-action="${action}" ${attrs}>${title}</button>`;
const check = (name, key, checked) => `<label class="check-row"><input type="checkbox" data-bind="${key}"${checked ? ' checked' : ''}> ${name}</label>`;

export function itemName(item, project) {
  if (item.type === 'text') return textValue(item, project).replace(/\s+/g, ' ').trim() || 'Empty text';
  if (item.type === 'icon') return ICONS[item.icon] + ' icon';
  if (item.asset) return project.assets[item.asset].name;
  return ASSET_TYPES[item.type];
}

export function renderStaticControls() {
  for (const target of $$('[data-icon]')) target.innerHTML = icon(target.dataset.icon);
  const insert = (name, type, key = '') => `<button type="button" data-insert="${type}" data-key="${key}">${name}</button>`;
  const group = (title, controls) => `<div><h3 class="group-title">${title}</h3><div class="insert-actions">${controls.join('')}</div></div>`;
  $('#element-list').innerHTML = '<div class="element-groups">' +
    group('Text & details', [insert('Custom text', 'text'), ...Object.entries(INFO).map(([key, name]) => insert(name, 'field', key))]) +
    group('Artwork', [insert('Logo', 'logo'), insert('Image', 'image'), insert('QR code', 'qr'), insert('QR image', 'qrImage')]) +
    group('Shapes', [insert('Divider', 'line'), insert('Rectangle', 'rect'), insert('Ellipse', 'ellipse'), insert('Triangle', 'triangle')]) +
    group('Contact icons', Object.entries(ICONS).map(([key, name]) => insert(name, 'icon', key))) + '</div>';
  $('#info-fields').innerHTML = Object.entries(INFO).map(([key, name]) => input(name, `info.${key}`, '', 'type="text" maxlength="300"')).join('');
}

export function syncInfo(project) {
  for (const key of Object.keys(INFO)) {
    const field = $(`[data-bind="info.${key}"]`);
    if (document.activeElement !== field || field.value !== project.info[key]) field.value = project.info[key];
  }
}

export function renderDesign(project, side, item, showCard = true) {
  if (showCard) {
    $('#card-settings').innerHTML = `<div class="panel-heading"><h2>Card settings</h2><p>Set the format for both sides.</p></div>
      <div class="form-stack">
        ${select('Size', 'card.format', project.format, Object.entries(FORMATS).map(([key, f]) => [key, f.label]))}
        ${select('Orientation', 'card.orientation', project.orientation, choices(['landscape', 'portrait']).map(([key]) => [key, key === 'landscape' ? 'Landscape' : 'Portrait']))}
        ${color('Side background', 'side.background', project.sides[side].background)}
        ${pair(number('Bleed (in)', 'card.bleed', project.bleed / 100, 0, .5, '.001'), number('Safe area (in)', 'card.safe', project.safe / 100, 0, .5, '.001'))}
      </div>`;
  }
  const panel = $('#selection-settings');
  if (!item) {
    panel.innerHTML = '<div class="section-gap"><p class="help">Select an element on the canvas or in Layers to adjust its properties.</p></div>';
    return;
  }
  const locked = item.locked ? ' disabled' : '';
  const isQR = item.type === 'qr' || item.type === 'qrImage';
  const field = (name, key, value, min, max, step) => number(name, `item.${key}`, value, min, max, step);
  let designFields = '';
  if (item.type === 'text') {
    designFields = (item.field ? `<p class="help">Linked to ${INFO[item.field]} in Business info.</p>${button('Edit as custom text', 'unlink-text', 'class="quiet-button"')}` :
      textArea('Text', 'item.text', item.text)) +
      select('Font family', 'item.font', item.font, choices(FONTS)) +
      pair(field('Size (pt)', 'size', item.size * .72, .72, 288, '.1'), select('Weight', 'item.weight', Math.min(item.weight, item.font === 'Lora' ? 700 : 800),
        [[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], ...(item.font === 'Lora' ? [] : [[800, 'Extra bold']])])) +
      pair(color('Text color', 'item.color', item.color), select('Alignment', 'item.align', item.align, [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])) +
      pair(field('Letter spacing (pt)', 'spacing', item.spacing * .72, -14.4, 28.8, '.1'), field('Line height', 'leading', item.leading, .7, 3, '.05')) +
      select('Text fit', 'control.textFit', item.maxLines ?? 'wrap', [['wrap', 'Wrap to width'], [1, 'Fit on one line'], [2, 'Fit on two lines']]);
  } else if (item.type === 'qr') {
    designFields = select('QR content type', 'item.mode', item.mode, Object.entries(QR_TYPES)) +
      (item.mode === 'vcard' ? '<p class="help">Uses your project’s Business info.</p>' :
      (item.mode === 'url' || item.mode === 'digital' ? check('Use website from Business info', 'item.businessWebsite', item.businessWebsite) : '') +
      (item.businessWebsite && ['url', 'digital'].includes(item.mode) ? '' : textArea(QR_TYPES[item.mode], 'item.value', item.value))) +
      pair(color('Foreground', 'item.fg', item.fg), color('Quiet zone', 'item.bg', item.bg)) +
      '<p class="help">Four blank modules are built in. Use Export to check the rendered code.</p>';
  } else if (item.type === 'icon') {
    designFields = select('Icon', 'item.icon', item.icon, Object.entries(ICONS)) + color('Color', 'item.color', item.color);
  } else if (['rect', 'ellipse', 'triangle', 'line'].includes(item.type)) {
    designFields = item.type === 'line' ? color('Fill', 'item.fill', item.fill) :
      pair(check('Fill', 'control.fill', Boolean(item.fill)), color('Fill color', 'item.fill', item.fill ?? '#83e5d2')) +
      pair(check('Stroke', 'control.stroke', Boolean(item.stroke)), color('Stroke color', 'item.stroke', item.stroke ?? '#182425')) +
      field('Stroke (pt)', 'strokeWidth', item.strokeWidth * .72, 0, 43.2, '.1');
  }
  if (item.radius !== undefined) designFields += field('Corner radius (pt)', 'radius', item.radius * .72, 0, 720, '.1');
  const colorRoles = [['custom', 'Custom'], ['primary', 'Primary'], ['secondary', 'Secondary'], ['accent', 'Accent'], ['background', 'Background']];
  const linkFields = [
    item.color || Object.hasOwn(item, 'fill') ? select('Color / fill', 'control.colorRole', item.colorRole || 'custom', colorRoles) : '',
    Object.hasOwn(item, 'stroke') ? select('Stroke color', 'control.strokeRole', item.strokeRole || 'custom', colorRoles) : '',
    item.type === 'text' ? select('Font', 'control.fontRole', item.fontRole || 'custom',
      [['custom', 'Custom'], ['heading', 'Heading'], ['body', 'Body']]) : ''
  ].filter(Boolean);
  const brandLinks = linkFields.length ?
    `<details class="element-brand-links"><summary>Brand links</summary><div class="form-stack">${linkFields.join('')}</div></details>` : '';
  panel.innerHTML = `<div class="section-gap">
    <div class="panel-heading"><h2>Element properties</h2><p id="element-name">${escape(itemName(item, project).slice(0, 70))}</p></div>
    <fieldset class="element-fields form-stack"${locked}><legend class="visually-hidden">Edit selected element</legend>
      ${designFields}
      ${pair(field('Center X (in)', 'x', item.x / 100, -40, 40, '.01'), field('Center Y (in)', 'y', item.y / 100, -40, 40, '.01'))}
      ${isQR ? field('Size (in)', 'w', item.w / 100, .01, 40, '.01') :
        pair(field('Width (in)', 'w', item.w / 100, .01, 40, '.01'), item.type === 'text' ? '' : field('Height (in)', 'h', item.h / 100, .01, 40, '.01'))}
      ${isQR ? '' : pair(field('Rotation (°)', 'rotation', item.rotation, -360, 360, '1'), field('Opacity (%)', 'opacity', item.opacity * 100, 0, 100, '1'))}
      ${select('Align to safe area', 'control.align', '', [['', 'Choose alignment'], ['left', 'Left'], ['centerX', 'Horizontal center'], ['right', 'Right'], ['top', 'Top'], ['centerY', 'Vertical center'], ['bottom', 'Bottom']])}
      <div class="action-row">
        ${button('Duplicate', 'duplicate')}${button('Delete', 'delete')}
        ${button('Raise', 'raise')}${button('Lower', 'lower')}
      </div>
      ${check('Decorative / may cross trim', 'item.decorative', item.decorative)}
      ${brandLinks}
    </fieldset>
    ${button(item.locked ? 'Unlock element' : 'Lock element', 'lock', 'class="quiet-button lock-action"')}
  </div>`;
}

export function renderBrand(project, suggestions = []) {
  const { brand } = project;
  const logo = project.assets[brand.logo];
  $('#inspector-brand').innerHTML = `<div class="panel-heading"><h2>Brand settings</h2><p>Apply colors, fonts, and logo to both sides.</p></div>
    <div class="form-stack">
      ${select('Palette', 'control.palette', '', [['', 'Choose a palette'], ...choices(Object.keys(PALETTES))])}
      ${pair(color('Primary', 'brand.primary', brand.primary), color('Secondary', 'brand.secondary', brand.secondary))}
      ${pair(color('Accent', 'brand.accent', brand.accent), color('Background', 'brand.background', brand.background))}
      ${select('Font pairing', 'control.fontPair', '', [['', 'Choose a pairing'], ...choices(Object.keys(FONT_PAIRS))])}
      ${select('Heading font', 'brand.heading', brand.heading, choices(FONTS))}
      ${select('Body font', 'brand.body', brand.body, choices(FONTS))}
      ${logo ? `<img class="brand-logo" alt="Current project logo" src="${logo.src}">` : ''}
      ${logo && suggestions.length ? `<div><p class="help">Use a logo color as the accent.</p><div class="suggestions">${suggestions.map(value =>
        button('', 'use-swatch', `style="--swatch:${value}" data-color="${value}" aria-label="Use ${value} as accent" title="${value}"`)).join('')}</div></div>` : ''}
      <div class="action-row">${button(logo ? 'Replace logo' : 'Upload logo', 'brand-logo')}${logo ? button('Add to side', 'place-logo') : ''}</div>
      ${button('Apply to both sides', 'apply-brand', 'class="primary-button wide"')}
      <p class="help">Applies new backgrounds and updates linked text, colors, and logos. Sizes and positions stay in place.</p>
    </div>`;
}

export function renderLayers(project, side, selected) {
  const items = project.sides[side].elements;
  $('#inspector-layers').innerHTML = `<div class="panel-heading"><h2>${side === 'front' ? 'Front' : 'Back'} layers</h2><p>Top layers sit in front.</p></div>
    ${items.length ? '<ol class="layer-list">' + items.slice().reverse().map(item => {
      const name = escape(itemName(item, project).slice(0, 80));
      return `<li><button class="layer-item" data-layer="${item.id}" aria-pressed="${selected?.id === item.id}" title="${name}">${name}</button>
      <button data-layer-lock="${item.id}" aria-label="${item.locked ? 'Unlock' : 'Lock'} ${name}">${icon(item.locked ? 'lock' : 'unlock')}</button></li>`;
    }).join('') + '</ol>' : '<p class="help">This side is empty.</p>'}
    ${selected ? `<div class="action-row">${button('Properties', 'properties')}${button('Raise', 'raise', selected.locked ? 'disabled' : '')}${button('Lower', 'lower', selected.locked ? 'disabled' : '')}</div>` : ''}`;
}
