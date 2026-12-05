import test from 'node:test';
import assert from 'node:assert/strict';
import { changeFormat, dimensions, element, FORMATS, newProject, validateProject } from '../model.js';
import { applyTemplate, starterProject, TEMPLATES } from '../templates.js';
import { qrPayload } from '../qr.js';

test('every template builds a valid independently editable project', () => {
  assert.equal(TEMPLATES.length, 11);
  const layouts = new Set();
  for (const { id } of TEMPLATES) {
    const project = newProject();
    applyTemplate(project, id);
    assert.strictEqual(validateProject(project), project);
    const manifest = Object.values(project.sides).map(side => side.elements.map(({ type, x, y }) => [type, x, y]));
    layouts.add(JSON.stringify(manifest));
    assert.equal(project.sides.front.elements.length === 0, id === 'blank');
    assert.equal(project.sides.back.elements.length === 0, id === 'blank');
  }
  assert.equal(layouts.size, TEMPLATES.length);
});

test('repeated portrait and landscape changes do not shrink elements', () => {
  const project = starterProject();
  const text = project.sides.front.elements.find(item => item.field === 'business');
  const original = { ...text };
  for (const [format, { inches: [long, short] }] of Object.entries(FORMATS)) {
    changeFormat(project, format, 'portrait');
    assert.deepEqual(dimensions(project), { w: short * 100, h: long * 100 });
    assert.equal(project.sides.back.elements.find(item => item.type === 'qr').w, project.sides.back.elements.find(item => item.type === 'qr').h);
    changeFormat(project, format, 'landscape');
    assert.deepEqual(dimensions(project), { w: long * 100, h: short * 100 });
  }
  changeFormat(project, 'us', 'landscape');
  for (const key of ['x', 'y', 'w', 'h', 'size']) assert.ok(Math.abs(text[key] - original[key]) < 1e-10, key);
});

test('rejects invalid assets, brand links, and non-square QR codes', () => {
  const project = newProject();
  const qr = element('qr');
  project.sides.front.elements.push(qr);
  qr.h = qr.w + 1;
  assert.throws(() => validateProject(project), /square/);
  qr.h = qr.w;
  qr.colorRole = 'invalid';
  assert.throws(() => validateProject(project), /brand link/);
  delete qr.colorRole;
  project.brand.logo = 'e38f1a2b-305d-4ab2-ad48-a102753e49d1';
  assert.throws(() => validateProject(project), /logo is missing/);
});

test('normalizes digital links and safely escapes linked vCard details', () => {
  const { info } = newProject();
  info.name = 'Émilie Ångström';
  info.business = 'Northline, Studio';
  const code = element('qr', { mode: 'digital', value: 'northline.example/card' });
  assert.equal(qrPayload(code, info), 'https://northline.example/card');
  assert.equal(qrPayload({ ...code, mode: 'phone', value: '+1 (202) 555-0147' }, info), 'tel:+12025550147');
  const vcard = qrPayload({ ...code, mode: 'vcard' }, info);
  assert.match(vcard, /N:Ångström;Émilie;;;/);
  assert.ok(vcard.includes('ORG:Northline\\, Studio'));
  assert.throws(() => qrPayload({ ...code, value: 'ftp://example.com' }, info), /HTTP or HTTPS/);
});
