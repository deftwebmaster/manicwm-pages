import { assetBudget, blankSide, changeFormat, clamp, copy, dimensions, draftOperation, element, FORMATS,
  id, openDraftStore, pruneAssets, SIDES, textValue, validateProject } from './model.js';
import { applyBrand, FONT_PAIRS, PALETTES, starterProject, TEMPLATES, applyTemplate } from './templates.js';
import { artworkBounds, drawCard, geometry, loadArtwork, loadImage, suggestColors } from './render.js';
import { $, $$, escape, itemName, renderBrand, renderDesign, renderLayers, renderStaticControls, syncInfo } from './controls.js';
import { importProject, download, prepareExport, saveProject } from './export.js';
import { makeWorkspace } from './workspace.js';

let project = starterProject();
let side = 'front';
let selected;
let inspectorTab = 'design';
let zoom = 1;
let images = new Map();
let artRequest = 0;
let db;
let saveTimer;
let noticeTimer;
let upload;
let editing;
let exportRequest = 0;
let prepared;
let paletteAsset;
let suggestions = [];
const undo = [];
const redo = [];
const guides = Object.fromEntries(['bleed', 'trim', 'safe', 'center', 'snap'].map(key => [key, $(`#guide-${key}`)]));
const currentSide = () => project.sides[side];
const other = () => side === 'front' ? 'back' : 'front';
const currentItem = () => currentSide().elements.find(item => item.id === selected);
const caps = name => name[0].toUpperCase() + name.slice(1);
const MAX_HISTORY = 45;

const workspace = makeWorkspace({
  viewport: $('#viewport'), surface: $('#surface'), artwork: $('#artwork'), overlay: $('#overlay'),
  guides, getState: () => ({ project, side, item: currentItem(), images, zoom }),
  select, finish: commit, cancel: before => { project = before; redraw(); }
});

function notice(message, error = false) {
  const el = $('#notice');
  clearTimeout(noticeTimer);
  el.hidden = false;
  el.toggleAttribute('data-error', error);
  el.textContent = message;
  noticeTimer = setTimeout(() => { el.hidden = true; }, 5150);
}

function draftStatus(message, failed = false) {
  const el = $('#draft-status');
  el.textContent = message;
  el.toggleAttribute('data-failed', failed);
}

async function saveDraft() {
  clearTimeout(saveTimer);
  if (!db) return;
  try {
    await draftOperation(db, 'readwrite', { project, side });
    draftStatus('Saved locally');
  } catch {
    draftStatus('Draft could not save', true);
  }
}

function scheduleSave() {
  if (!db) return;
  draftStatus('Saving locally…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveDraft, 230);
}

function remember(before) {
  if (undo.length >= MAX_HISTORY) undo.shift();
  undo.push(before);
  redo.length = 0;
}

function commit(before) {
  remember(before);
  pruneAssets(project);
  redraw();
  scheduleSave();
}

function update(edit) {
  const before = copy(project);
  edit();
  commit(before);
}

function history(source, target) {
  flushEdit();
  if (!source.length) return;
  target.push(copy(project));
  project = source.pop();
  redraw();
  scheduleSave();
}

function flushEdit() {
  if (editing) {
    const { before } = editing;
    editing = null;
    remember(before);
    $('#undo').disabled = false;
    $('#redo').disabled = true;
    const item = currentItem();
    renderLayers(project, side, item);
    syncSelectionLabel(item);
    scheduleSave();
  }
}

function select(id, fromLayer = false) {
  if (selected === id) return;
  selected = id;
  if (!fromLayer && id && inspectorTab === 'brand') chooseTab('inspector', 'design');
  if (!fromLayer && id && matchMedia('(max-width: 760px)').matches) {
    $('#inspector-toggle').setAttribute('aria-expanded', 'true');
  }
  refreshSelection();
  workspace.draw();
}

function chooseTab(group, key) {
  if (group === 'inspector') inspectorTab = key;
  for (const tab of $$(`[data-${group}]`)) {
    const target = tab.dataset[group];
    tab.setAttribute('aria-pressed', String(target === key));
    $(`#${group}-${target}`).hidden = target !== key;
  }
  if (group === 'inspector' && key === 'brand') refreshBrand();
}

function refreshBrand() {
  renderBrand(project, suggestions);
  const asset = project.assets[project.brand.logo];
  if (!asset || paletteAsset === asset.src) return;
  paletteAsset = asset.src;
  suggestions = [];
  const source = asset.src;
  void loadImage(source).then(image => {
    if (project.assets[project.brand.logo]?.src !== source) return;
    suggestions = suggestColors(image);
    if (inspectorTab === 'brand') renderBrand(project, suggestions);
  }).catch(() => {});
}

function refreshSelection(renderCard = false) {
  const item = currentItem();
  renderDesign(project, side, item, renderCard);
  renderLayers(project, side, item);
  syncSelectionLabel(item);
}

function syncSelectionLabel(item) {
  const name = item && itemName(item, project);
  $('#selection-status').textContent = name ? `Selected · ${name.slice(0, 55)}` : 'Choose an element to edit it.';
  const node = $('#element-name');
  if (node && name) node.textContent = name.slice(0, 70);
}

function showDimensions() {
  const unit = ['eu', 'uk'].includes(project.format) ? 'mm' : 'in';
  const { w, h } = dimensions(project);
  const factor = unit === 'mm' ? .254 : .01;
  const measurement = value => Number((value * factor).toFixed(2));
  $('#card-dimensions').textContent = `${measurement(w)} × ${measurement(h)} ${unit}`;
  $('#zoom-value').textContent = zoom === 1 ? 'Fit' : `${Math.round(zoom * 100)}%`;
}

function redraw() {
  for (const key of SIDES) $(`[data-side="${key}"]`).setAttribute('aria-pressed', String(key === side));
  $('#surface-label').textContent = `${caps(side)} design`;
  $('#copy-side').textContent = `Copy ${side} to ${other()}`;
  $('#undo').disabled = undo.length === 0;
  $('#redo').disabled = redo.length === 0;
  showDimensions();
  syncInfo(project);
  refreshSelection(true);
  if (inspectorTab === 'brand') refreshBrand();
  workspace.draw();
  const request = ++artRequest;
  void loadArtwork(project, [side]).then(art => {
    if (request !== artRequest) return;
    images = art.images;
    workspace.draw();
  });
}

function setSide(next) {
  if (next === side) return;
  flushEdit();
  side = next;
  selected = undefined;
  redraw();
  scheduleSave();
}

function itemRoom() {
  if (currentSide().elements.length < 150) return true;
  notice('This side has reached the 150-element limit.', true);
  return false;
}

function added(item) {
  currentSide().elements.push(item);
  selected = item.id;
  chooseTab('inspector', 'design');
  if (matchMedia('(max-width: 760px)').matches) $('#inspector-toggle').setAttribute('aria-expanded', 'true');
}

function defaultLocation() {
  const { w, h } = dimensions(project);
  return { x: w / 2, y: h / 2 };
}

function readableColor() {
  const background = currentSide().background;
  const sum = parseInt(background.slice(1, 3), 16) * .213 + parseInt(background.slice(3, 5), 16) * .715 +
    parseInt(background.slice(5), 16) * .072;
  return sum > 130 ? '#192322' : '#ffffff';
}

function positionAsset(type, key) {
  const { width, height } = project.assets[key];
  const w = type === 'qrImage' ? 85 : 88 * Math.min(width / height, 1);
  const h = type === 'qrImage' ? 85 : 88 * Math.min(height / width, 1);
  return { ...defaultLocation(), w: Math.max(1, w), h: Math.max(1, h), asset: key };
}

function addItem(type, key) {
  if (!itemRoom()) return;
  if (['image', 'qrImage', 'logo'].includes(type)) {
    if (type === 'logo' && project.brand.logo) {
      update(() => added(element('image', { ...positionAsset('image', project.brand.logo), brandLogo: true })));
    } else requestArt(type);
    return;
  }
  const position = defaultLocation();
  const color = readableColor();
  const fields = type === 'field' || type === 'text';
  const options = fields ? { ...position, color, w: dimensions(project).w * .67, font: project.brand.body, fontRole: 'body',
    ...(type === 'field' ? { field: key } : {}) } : { ...position, ...(type === 'icon' ? { icon: key, color } : {}) };
  update(() => added(element(fields ? 'text' : type, options)));
}

function requestArt(type) {
  upload = { type, project, side };
  $('#art-file').value = '';
  $('#art-file').click();
}

async function handleAsset(file) {
  const request = upload;
  upload = null;
  if (!file || !request) return;
  try {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Choose a PNG, JPEG, WebP, or GIF image.');
    if (file.size > 10e6) throw new Error('Choose an image under 10 MB.');
    const source = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('The image could not be read.'));
      reader.readAsDataURL(file);
    });
    const image = await loadImage(source);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    if (width * height > 40e6 || Math.max(width, height) > 16000) throw new Error('The image exceeds the supported pixel dimensions.');
    if (request.type === 'qrImage' && width !== height) throw new Error('Choose a square QR image with its original quiet zone.');
    if (request.project !== project || request.side !== side) throw new Error('The active project or side changed. Add the image again on the intended side.');
    if (request.type !== 'brand-logo' && !itemRoom()) return;
    const decodedPixels = Object.values(project.assets).reduce((sum, asset) => sum + asset.width * asset.height, 0);
    if (assetBudget(project) + source.length > 32e6 || decodedPixels + width * height > 70e6 || Object.keys(project.assets).length >= 60) {
      throw new Error('This project has reached its image storage limit. Remove a large image or use a smaller file.');
    }
    const key = id();
    update(() => {
      project.assets[key] = { src: source, width, height, name: file.name.slice(0, 200) };
      images.set(key, image);
      if (request.type === 'brand-logo' || request.type === 'logo') project.brand.logo = key;
      if (request.type !== 'brand-logo') added(element(request.type === 'qrImage' ? 'qrImage' : 'image',
        { ...positionAsset(request.type, key), ...(request.type === 'logo' ? { brandLogo: true } : {}) }));
    });
    notice('Image added.');
  } catch (error) { notice(error.message, true); }
}

function alignItem(item, direction) {
  const { w, h } = dimensions(project);
  const { safe } = project;
  const bounds = artworkBounds(item, project);
  if (direction === 'left') item.x += safe - bounds.left;
  if (direction === 'right') item.x += w - safe - bounds.right;
  if (direction === 'centerX') item.x = w / 2;
  if (direction === 'top') item.y += safe - bounds.top;
  if (direction === 'bottom') item.y += h - safe - bounds.bottom;
  if (direction === 'centerY') item.y = h / 2;
  item.x = clamp(item.x, -4000, 4000);
  item.y = clamp(item.y, -4000, 4000);
}

function setBoundField(field) {
  const [scope, key] = field.dataset.bind.split('.');
  const item = currentItem();
  let value = field.value;
  if (field.type === 'number') {
    if (value === '') { redraw(); return; }
    value = clamp(Number(value), Number(field.min), Number(field.max));
  }
  if (field.type === 'checkbox') value = field.checked;
  if (key === 'weight') value = Number(value);
  if (scope === 'info' || (scope === 'item' && ['text', 'value'].includes(key))) return;
  if (scope === 'item' && (!item || item.locked)) return;
  if (value === '' && (scope === 'control' || scope === 'item')) return;
  update(() => {
    if (scope === 'card') {
      if (key === 'format' || key === 'orientation') {
        changeFormat(project, key === 'format' ? value : project.format, key === 'orientation' ? value : project.orientation);
      } else project[key] = value * 100;
    }
    if (scope === 'side') currentSide()[key] = value;
    if (scope === 'brand') project.brand[key] = value;
    if (scope === 'item') {
      if (['x', 'y', 'w', 'h'].includes(key)) value = clamp(value * 100, ['w', 'h'].includes(key) ? 1 : -4000, 4000);
      if (['size', 'spacing', 'strokeWidth', 'radius'].includes(key)) {
        const ranges = { size: [1, 400], spacing: [-20, 40], strokeWidth: [0, 60], radius: [0, 1000] };
        value = clamp(value / .72, ...ranges[key]);
      }
      if (key === 'opacity') value /= 100;
      item[key] = value;
      if (key === 'color' || key === 'fill') delete item.colorRole;
      if (key === 'stroke') delete item.strokeRole;
      if (key === 'font') delete item.fontRole;
      if (key === 'w' && ['qr', 'qrImage'].includes(item.type)) item.h = value;
      if (key === 'mode' && !['url', 'digital'].includes(value)) item.businessWebsite = false;
      if (key === 'font' && value === 'Lora') item.weight = Math.min(item.weight, 700);
    }
    if (scope === 'control') {
      if (key === 'fill') {
        item.fill = value ? (item.colorRole ? project.brand[item.colorRole] : '#83e5d2') : null;
        if (!value) delete item.colorRole;
      }
      if (key === 'stroke') {
        item.stroke = value ? (item.strokeRole ? project.brand[item.strokeRole] : '#182425') : null;
        if (!value) delete item.strokeRole;
      }
      if (['colorRole', 'strokeRole', 'fontRole'].includes(key)) {
        if (value === 'custom') delete item[key];
        else {
          const property = key === 'fontRole' ? 'font' : key === 'strokeRole' ? 'stroke' :
            item.color ? 'color' : 'fill';
          item[key] = value;
          item[property] = project.brand[value];
          if (property === 'font' && item.font === 'Lora') item.weight = Math.min(item.weight, 700);
        }
      }
      if (key === 'align') alignItem(item, value);
      if (key === 'textFit') {
        if (value === 'wrap') delete item.maxLines;
        else item.maxLines = Number(value);
      }
      if (key === 'palette') {
        const [primary, secondary, accent, background] = PALETTES[value];
        Object.assign(project.brand, { primary, secondary, accent, background });
      }
      if (key === 'fontPair') {
        const [heading, body] = FONT_PAIRS[value];
        Object.assign(project.brand, { heading, body });
      }
    }
  });
  const replacement = $(`[data-bind="${field.dataset.bind}"]`);
  if (replacement) {
    const links = replacement.closest('.element-brand-links');
    if (links) links.open = true;
    replacement.focus({ preventScroll: true });
  }
}

function liveField(field) {
  const bind = field.dataset.bind;
  if (!bind) return;
  const [scope, key] = bind.split('.');
  if (scope !== 'info' && !(scope === 'item' && ['text', 'value'].includes(key))) return;
  if (editing?.field !== field) {
    flushEdit();
    editing = { field, before: copy(project) };
  }
  const object = scope === 'info' ? project.info : currentItem();
  if (!object) return;
  object[key] = field.value;
  workspace.draw();
  scheduleSave();
}

function confirmAction(title, message, label) {
  const dialog = $('#confirm-dialog');
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = message;
  $('#confirm-button').textContent = label;
  dialog.returnValue = 'cancel';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
    dialog.showModal();
  });
}

function newOrReset(reset = false) {
  const next = starterProject();
  if (!reset) {
    applyTemplate(next, 'blank');
    for (const key of Object.keys(next.info)) next.info[key] = '';
  }
  update(() => {
    project = next;
    side = 'front';
    selected = undefined;
    zoom = 1;
  });
  notice(reset ? 'Project reset.' : 'New blank project.');
}

async function loadTemplate(key) {
  if (SIDES.some(name => project.sides[name].elements.length) &&
    !await confirmAction('Use this template?', 'This replaces the artwork on both sides and keeps your business info. You can undo the change.', 'Apply template')) return;
  update(() => {
    applyTemplate(project, key);
    side = 'front';
    selected = undefined;
    zoom = 1;
  });
  if (matchMedia('(max-width: 760px)').matches) $('#library-toggle').setAttribute('aria-expanded', 'false');
}

async function renderTemplates() {
  $('#template-list').innerHTML = TEMPLATES.map(template => `<button class="template" data-template="${template.id}"><canvas width="350" height="200" aria-hidden="true"></canvas><span class="template-title"><span>${escape(template.name)}</span><small>${escape(template.style)}</small></span></button>`).join('');
  await loadArtwork(starterProject(), SIDES, { allFonts: true });
  for (const template of TEMPLATES) {
    const sample = starterProject();
    applyTemplate(sample, template.id);
    const canvas = $(`[data-template="${template.id}"] canvas`);
    drawCard(canvas, sample, 'front', geometry(sample, 100), new Map(), true);
  }
}

async function showPreview() {
  const dialog = $('#preview-dialog');
  dialog.showModal();
  const art = await loadArtwork(project, SIDES);
  const geo = geometry(project, 200);
  for (const name of SIDES) drawCard($(`#preview-${name}`), project, name, geo, art.images, true);
}

function exportOptions() {
  const format = $('#export-format').value;
  const sides = $('#export-sides').value;
  return { format, sides: sides === 'both' ? SIDES : [sides], zipFormat: $('#export-zip').value,
    dpi: Number($('#export-dpi').value), bleed: $('#export-edges').value === 'bleed', marks: $('#export-marks').checked };
}

function showResults(results) {
  const target = $('#preflight');
  if (!results.length) {
    target.innerHTML = '<p>No print warnings found.</p>';
    return;
  }
  const errors = results.filter(result => result.level === 'error').length;
  const warnings = results.filter(result => result.level === 'warning').length;
  const heading = errors ? 'Fix these errors before exporting.' : warnings ? 'Review the warnings or download anyway.' : 'Print checks complete.';
  target.innerHTML = `<p><strong>${heading}</strong></p><ul>${results.map(({ level, message }) =>
    `<li data-level="${level}">${level === 'pass' ? '' : `<strong>${caps(level)} </strong>`}${escape(message)}</li>`).join('')}</ul>`;
}

async function checkExport() {
  const request = ++exportRequest;
  const options = exportOptions();
  const { format, dpi } = options;
  const preflight = $('#preflight');
  const summary = $('#export-summary');
  const button = $('#download');
  const json = format === 'json';
  prepared = null;
  button.disabled = !json;
  $('#export-zip-field').hidden = format !== 'zip';
  $('#export-marks-field').hidden = format !== 'pdf';
  for (const label of $$('[data-artwork-export]')) label.hidden = json;
  preflight.hidden = json;
  if (json) {
    summary.textContent = 'Includes both sides, editable elements, and embedded images.';
    return;
  }
  const geo = geometry(project, dpi, options.bleed);
  const size = number => Number((number / 100).toFixed(4));
  const artworkSize = `${size(geo.width)} × ${size(geo.height)} in`;
  const formatLabel = {
    pdf: `Lossless RGB PDF · ${artworkSize} artwork · one page per side${options.marks ? ' · 0.2 in crop-mark margin' : ''}`,
    svg: `RGB SVG · ${artworkSize} · vector shapes and QR codes with embedded text and images`,
    jpg: `RGB JPEG · ${geo.px} × ${geo.py} px per side · compressed artwork`,
    png: `RGB PNG · ${geo.px} × ${geo.py} px per side`
  };
  summary.textContent = (formatLabel[format === 'zip' ? options.zipFormat : format] ?? '') +
    (options.sides.length > 1 && format !== 'pdf' || format === 'zip' ? ' · ZIP download' : '');
  preflight.innerHTML = '<p>Rendering artwork and running print checks…</p>';
  try {
    const result = await prepareExport(copy(project), options);
    if (request !== exportRequest) return;
    prepared = result;
    button.disabled = !result.blob;
    showResults(result.results);
  } catch (error) {
    if (request === exportRequest) showResults([{ level: 'error', message: error.message || 'This artwork could not be exported.' }]);
  }
}

function editItem(action) {
  const item = currentItem();
  if (!item || (item.locked && action !== 'lock')) return;
  const items = currentSide().elements;
  const index = items.indexOf(item);
  const to = index + (action === 'raise' ? 1 : -1);
  if (['raise', 'lower'].includes(action) && (to < 0 || to >= items.length)) return;
  if (action === 'duplicate' && !itemRoom()) return;
  update(() => {
    switch (action) {
      case 'duplicate': {
        const dupe = { ...item, id: id(), x: clamp(item.x + 8, -4000, 4000), y: clamp(item.y + 8, -4000, 4000) };
        items.splice(index + 1, 0, dupe);
        selected = dupe.id;
        break;
      }
      case 'delete': items.splice(index, 1); selected = undefined; break;
      case 'raise': case 'lower': [items[index], items[to]] = [items[to], items[index]]; break;
      case 'lock': item.locked = !item.locked; break;
      case 'unlink-text':
        item.text = textValue(item, project);
        delete item.field;
        delete item.upper;
        break;
    }
  });
}

const actions = {
  undo: () => history(undo, redo),
  redo: () => history(redo, undo),
  save: () => saveProject(project),
  import: () => { $('#project-file').value = ''; $('#project-file').click(); },
  new: async () => { if (await confirmAction('Start a new project?', 'Save a project file first if you want to keep a separate copy of this draft.', 'Start new')) newOrReset(); },
  reset: async () => { if (await confirmAction('Reset this project?', 'Restore the original CardCraft sample. You can undo the reset.', 'Reset project')) newOrReset(true); },
  'copy-side': async () => {
    if (await confirmAction(`Copy ${side} to ${other()}?`, 'This replaces the artwork and background on the destination side.', 'Copy side')) {
      update(() => { project.sides[other()] = copy(currentSide()); });
    }
  },
  swap: () => update(() => {
    [project.sides.front, project.sides.back] = [project.sides.back, project.sides.front];
    selected = undefined;
  }),
  'clear-side': async () => {
    if (await confirmAction(`Clear the ${side}?`, 'This removes every element and resets the background on this side.', 'Clear side')) {
      update(() => { project.sides[side] = blankSide(); selected = undefined; });
    }
  },
  preview: showPreview,
  export: () => { $('#export-dialog').showModal(); void checkExport(); },
  'zoom-fit': () => { zoom = 1; showDimensions(); workspace.draw(); },
  'zoom-in': () => { zoom = clamp(Math.round((zoom + .25) * 100) / 100, .5, 3); showDimensions(); workspace.draw(); },
  'zoom-out': () => { zoom = clamp(Math.round((zoom - .25) * 100) / 100, .5, 3); showDimensions(); workspace.draw(); },
  'brand-logo': () => requestArt('brand-logo'),
  'place-logo': () => addItem('logo'),
  'apply-brand': () => { update(() => applyBrand(project)); notice('Brand settings applied to both sides.'); },
  'use-swatch': button => update(() => { project.brand.accent = button.dataset.color; }),
  properties: () => { chooseTab('inspector', 'design'); $(`[data-inspector="design"]`).focus(); }
};

renderStaticControls();
const studio = $('#studio');
studio.addEventListener('input', event => liveField(event.target));
studio.addEventListener('change', event => {
  if (event.target.dataset.bind) setBoundField(event.target);
  if (event.target.id.startsWith('guide-')) workspace.draw();
});
studio.addEventListener('focusout', event => {
  if (editing?.field === event.target) {
    // Let the next pointer or tab target resolve before replacing inspector controls.
    setTimeout(() => {
      if (editing?.field === event.target && document.activeElement !== event.target) flushEdit();
    }, 0);
  }
});
studio.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target) return;
  const { action, side: nextSide, library, inspector, template, layer, layerLock, insert, key } = target.dataset;
  if (editing && editing.field !== target) flushEdit();
  if (target.classList.contains('drawer-toggle')) target.setAttribute('aria-expanded', String(target.getAttribute('aria-expanded') !== 'true'));
  if (nextSide) setSide(nextSide);
  if (library) chooseTab('library', library);
  if (inspector) chooseTab('inspector', inspector);
  if (template) void loadTemplate(template);
  if (insert) addItem(insert, key);
  if (layer || layerLock) {
    select(layer || layerLock, true);
    if (layerLock) editItem('lock');
    const replacement = $(`[data-${layerLock ? 'layer-lock' : 'layer'}="${layer || layerLock}"]`);
    replacement?.focus();
  }
  if (action) {
    const menu = target.closest('details');
    if (menu) { menu.open = false; menu.querySelector('summary').focus(); }
    if (actions[action]) void actions[action](target);
    else {
      editItem(action);
      $(`#inspector-${inspectorTab} [data-action="${action}"]:not(:disabled)`)?.focus({ preventScroll: true });
    }
  }
});

$('#project-file').addEventListener('change', async event => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    const imported = await importProject(file);
    if (!await confirmAction('Open project file?', 'The imported project becomes the current browser draft. You can undo the change.', 'Open project')) return;
    update(() => { project = imported; side = 'front'; selected = undefined; zoom = 1; });
    notice('Project opened.');
  } catch (error) { notice(error.message, true); }
});
$('#art-file').addEventListener('change', event => void handleAsset(event.target.files[0]));

document.addEventListener('click', event => {
  for (const menu of $$('.project-menu[open]')) if (!menu.contains(event.target)) menu.open = false;
  const close = event.target.closest('[data-close]');
  if (close) close.closest('dialog').close();
  const choice = event.target.closest('[data-preview-bg], [data-preview-mode]');
  if (choice) {
    const attribute = choice.hasAttribute('data-preview-bg') ? 'bg' : 'mode';
    const value = choice.getAttribute(`data-preview-${attribute}`);
    $('#preview-dialog').dataset[attribute] = value;
    for (const button of $$('[data-preview-' + attribute + ']')) button.setAttribute('aria-pressed', String(button === choice));
  }
});

$('#export-dialog').addEventListener('change', () => void checkExport());
$('#export-dialog').addEventListener('close', () => { exportRequest++; prepared = null; });
$('#download').addEventListener('click', () => {
  if (exportOptions().format === 'json') saveProject(project);
  else if (prepared?.blob) download(prepared.blob, prepared.name);
  else return;
  $('#export-dialog').close();
  notice('Download started.');
});

document.addEventListener('keydown', event => {
  if ($('dialog[open]') || !studio.contains(document.activeElement) || workspace.isDragging()) return;
  if (event.key === 'Escape') {
    const menu = $('.project-menu[open]');
    if (menu) { menu.open = false; menu.querySelector('summary').focus(); }
    else select(undefined);
    return;
  }
  if (event.target.matches('input, textarea, select, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  const modifier = event.metaKey || event.ctrlKey;
  if (modifier && (key === 'z' || key === 'y')) {
    event.preventDefault();
    const forward = key === 'y' || event.shiftKey;
    history(forward ? redo : undo, forward ? undo : redo);
  }
  const item = currentItem();
  if (!item || item.locked) return;
  if (modifier && key === 'd') { event.preventDefault(); editItem('duplicate'); }
  if (key === 'delete' || key === 'backspace') { event.preventDefault(); editItem('delete'); }
  const deltas = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (!modifier && Object.hasOwn(deltas, key) && (event.target === $('#overlay') || event.target.hasAttribute('data-layer'))) {
    event.preventDefault();
    const [x, y] = deltas[key].map(value => value * (event.shiftKey ? 10 : 1));
    update(() => { item.x = clamp(item.x + x, -4000, 4000); item.y = clamp(item.y + y, -4000, 4000); });
    if (event.target.hasAttribute('data-layer')) $(`[data-layer="${item.id}"]`)?.focus();
  }
});

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void saveDraft(); });

async function start() {
  studio.inert = true;
  redraw();
  void renderTemplates();
  try {
    db = await openDraftStore();
    const draft = await draftOperation(db, 'readonly');
    if (draft) {
      project = validateProject(draft.project);
      side = SIDES.includes(draft.side) ? draft.side : side;
      redraw();
      draftStatus('Draft restored');
    } else await saveDraft();
  } catch {
    draftStatus(db ? 'Draft could not restore' : 'Browser saving unavailable', true);
  } finally {
    studio.inert = false;
  }
}
void start();
