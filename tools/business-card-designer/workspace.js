import { clamp, copy, dimensions } from './model.js';
import { artworkBounds, box, drawCard, geometry } from './render.js';

const radians = degrees => degrees * Math.PI / 180;
const rotate = (x, y, angle) => ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });
const isQR = item => item.type === 'qr' || item.type === 'qrImage';
const degrees = (x, y) => Math.atan2(y, x) * 180 / Math.PI;

export function makeWorkspace({ viewport, surface, artwork, overlay, guides, getState, select, finish, cancel }) {
  const ctx = overlay.getContext('2d');
  let metrics;
  let drag;
  let snapLines = {};
  let viewZoom = 1;

  function draw() {
    const { project, side, item, images, zoom } = getState();
    if (!viewport.clientWidth) return;
    const style = getComputedStyle(viewport);
    const paddingX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const paddingY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const { w, h } = dimensions(project);
    const edge = guides.bleed.checked ? project.bleed : 0;
    const width = w + edge * 2;
    const height = h + edge * 2;
    const fit = Math.min((viewport.clientWidth - paddingX) / width, (viewport.clientHeight - paddingY) / height, 2.3) * .97;
    viewZoom = Math.max(.1, fit) * zoom;
    const dpr = Math.min(3, devicePixelRatio || 1);
    const geo = geometry(project, viewZoom * dpr * 100, guides.bleed.checked);
    surface.style.width = `${width * viewZoom}px`;
    surface.style.height = `${height * viewZoom}px`;
    drawCard(artwork, project, side, geo, images, true);
    if (overlay.width !== geo.px) overlay.width = geo.px;
    if (overlay.height !== geo.py) overlay.height = geo.py;
    metrics = geo;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, geo.px, geo.py);
    ctx.setTransform(geo.sx, 0, 0, geo.sy, edge * geo.sx, edge * geo.sy);
    const stroke = 1 / viewZoom;
    ctx.lineWidth = stroke;
    if (edge) {
      ctx.fillStyle = '#1f3b4c60';
      ctx.beginPath();
      ctx.rect(-edge, -edge, width, height);
      ctx.rect(0, 0, w, h);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#eea36c';
      ctx.strokeRect(-edge + stroke, -edge + stroke, width - 2 * stroke, height - 2 * stroke);
    }
    if (guides.trim.checked) {
      ctx.strokeStyle = edge ? '#ffbc8b' : '#345a5d';
      const inset = edge ? 0 : stroke / 2;
      ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
    }
    if (guides.safe.checked) {
      const safe = project.safe;
      ctx.setLineDash([4 * stroke, 4 * stroke]);
      ctx.lineWidth = stroke * 1.7;
      ctx.strokeStyle = '#15362e80';
      ctx.strokeRect(safe, safe, w - 2 * safe, h - 2 * safe);
      ctx.lineWidth = stroke;
      ctx.strokeStyle = '#98d8c7c9';
      ctx.strokeRect(safe, safe, w - 2 * safe, h - 2 * safe);
      ctx.setLineDash([]);
    }
    if (guides.center.checked || snapLines.x !== undefined || snapLines.y !== undefined) {
      ctx.strokeStyle = '#55bfbb';
      ctx.setLineDash([4 * stroke, 3 * stroke]);
      ctx.beginPath();
      if (guides.center.checked || snapLines.x !== undefined) {
        const x = snapLines.x ?? w / 2;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      if (guides.center.checked || snapLines.y !== undefined) {
        const y = snapLines.y ?? h / 2;
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!item) return;
    const selection = box(item, project);
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(radians(item.rotation));
    ctx.lineWidth = 2.6 * stroke;
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(-selection.w / 2, -selection.h / 2, selection.w, selection.h);
    ctx.lineWidth = 1.1 * stroke;
    ctx.strokeStyle = item.locked ? '#6d817b' : '#00836c';
    ctx.strokeRect(-selection.w / 2, -selection.h / 2, selection.w, selection.h);
    if (!item.locked) {
      const handle = 7 * stroke;
      const corner = [selection.w / 2, selection.h / 2];
      if (!isQR(item)) {
        const top = -selection.h / 2;
        ctx.beginPath();
        ctx.moveTo(0, top);
        ctx.lineTo(0, top - 15 * stroke);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, top - 15 * stroke, 4 * stroke, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.fillRect(corner[0] - handle / 2, corner[1] - handle / 2, handle, handle);
      ctx.strokeRect(corner[0] - handle / 2, corner[1] - handle / 2, handle, handle);
    }
    ctx.restore();
  }

  function point(event) {
    const rect = overlay.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * metrics.width / rect.width - metrics.edge,
      y: (event.clientY - rect.top) * metrics.height / rect.height - metrics.edge
    };
  }
  function localPoint(p, item) {
    return rotate(p.x - item.x, p.y - item.y, -radians(item.rotation));
  }
  function hit(p, item, project, pad = 0) {
    const local = localPoint(p, item);
    const { w, h } = box(item, project);
    if (item.type === 'ellipse') {
      const distance = Math.hypot(local.x / (w / 2 + pad), local.y / (h / 2 + pad));
      if (!item.fill && item.stroke) return Math.abs(distance - 1) <= (item.strokeWidth + 2 * pad) / Math.min(w, h);
      return distance <= 1;
    }
    if (Math.abs(local.x) > w / 2 + pad || Math.abs(local.y) > h / 2 + pad) return false;
    if (item.type === 'triangle') return Math.abs(local.x) <= w * (local.y + h / 2) / (2 * h) + pad;
    if (item.type === 'rect' && !item.fill && item.stroke) {
      return Math.abs(Math.abs(local.x) - w / 2) <= pad + item.strokeWidth ||
        Math.abs(Math.abs(local.y) - h / 2) <= pad + item.strokeWidth;
    }
    return true;
  }
  function handleAt(p, item, project, touch = false) {
    if (!item || item.locked) return '';
    const local = localPoint(p, item);
    const { w, h } = box(item, project);
    const tolerance = (touch ? 12 : 7) / viewZoom;
    if (Math.hypot(local.x - w / 2, local.y - h / 2) <= tolerance) return 'resize';
    if (!isQR(item) && Math.hypot(local.x, local.y + h / 2 + 15 / viewZoom) <= tolerance) return 'rotate';
    return '';
  }

  overlay.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || !metrics) return;
    const p = point(event);
    const { project, side, item } = getState();
    const handle = handleAt(p, item, project, event.pointerType !== 'mouse');
    const items = project.sides[side].elements;
    const target = handle ? item : items.findLast(candidate => !candidate.locked && hit(p, candidate, project, 3 / viewZoom)) ??
      items.findLast(candidate => candidate.locked && !candidate.decorative && hit(p, candidate, project, 3 / viewZoom));
    overlay.focus({ preventScroll: true });
    select(target?.id);
    if (!target || target.locked) return;
    drag = { mode: handle || 'move', target, item: { ...target }, box: box(target, project),
      before: copy(project), start: p, id: event.pointerId, changed: false };
    overlay.setPointerCapture(event.pointerId);
  });

  function snap(item, project, side) {
    const b = artworkBounds(item, project);
    const { w, h } = dimensions(project);
    const { safe } = project;
    const targetsX = [w / 2, safe, w - safe, 0, w];
    const targetsY = [h / 2, safe, h - safe, 0, h];
    for (const other of project.sides[side].elements) {
      if (other.id === item.id || other.decorative) continue;
      const bound = artworkBounds(other, project);
      targetsX.push(other.x, bound.left, bound.right);
      targetsY.push(other.y, bound.top, bound.bottom);
    }
    function nearest(positions, targets) {
      let distance = 6 / viewZoom;
      let match;
      for (const target of targets) for (const position of positions) {
        const delta = target - position;
        if (Math.abs(delta) < distance) {
          distance = Math.abs(delta);
          match = { delta, target };
        }
      }
      return match;
    }
    const x = nearest([item.x, b.left, b.right], targetsX);
    const y = nearest([item.y, b.top, b.bottom], targetsY);
    if (x) item.x += x.delta;
    if (y) item.y += y.delta;
    return { x: x?.target, y: y?.target };
  }

  overlay.addEventListener('pointermove', event => {
    if (!metrics) return;
    const p = point(event);
    const { project, side, item } = getState();
    if (!drag) {
      const handle = handleAt(p, item, project);
      const mover = project.sides[side].elements.findLast(candidate => !candidate.locked && hit(p, candidate, project, 2 / viewZoom));
      overlay.style.cursor = handle === 'resize' ? 'nwse-resize' : handle === 'rotate' ? 'crosshair' : mover ? 'move' : 'default';
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = p.x - drag.start.x;
    const dy = p.y - drag.start.y;
    if (!drag.changed && Math.hypot(dx, dy) * viewZoom < 2) return;
    const target = drag.target;
    const from = drag.item;
    drag.changed = true;
    if (drag.mode === 'move') {
      target.x = clamp(from.x + dx, -3980, 3980);
      target.y = clamp(from.y + dy, -3980, 3980);
      snapLines = guides.snap.checked && !event.altKey ? snap(target, project, side) : {};
    } else if (drag.mode === 'rotate') {
      const delta = degrees(p.x - from.x, p.y - from.y) - degrees(drag.start.x - from.x, drag.start.y - from.y);
      const angle = (from.rotation + delta + 900) % 360 - 180;
      target.rotation = event.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
    } else {
      const vector = rotate(dx, dy, -radians(from.rotation));
      const proportional = isQR(from) || from.type === 'image' || from.type === 'text' || event.shiftKey;
      if (proportional) {
        const lower = from.type === 'text' ? Math.max(1 / from.size, 1 / from.w) : 1 / Math.min(from.w, from.h);
        const upper = from.type === 'text' ? Math.min(400 / from.size, 4000 / from.w) : 4000 / Math.max(from.w, from.h);
        const factor = clamp(1 + (drag.box.w * vector.x + drag.box.h * vector.y) /
          (drag.box.w ** 2 + drag.box.h ** 2), lower, upper);
        target.w = from.w * factor;
        target.h = from.h * factor;
        if (from.type === 'text') {
          target.size = from.size * factor;
          target.spacing = clamp(from.spacing * factor, -20, 40);
        }
      } else {
        target.w = clamp(from.w + vector.x, 1, 4000);
        target.h = clamp(from.h + vector.y, 1, 4000);
      }
      const actual = box(target, project);
      const center = rotate((actual.w - drag.box.w) / 2, (actual.h - drag.box.h) / 2, radians(from.rotation));
      target.x = clamp(from.x + center.x, -4000, 4000);
      target.y = clamp(from.y + center.y, -4000, 4000);
    }
    draw();
  });

  function stop(event, cancelled = false) {
    if (!drag || drag.id !== event.pointerId) return;
    const { before, changed } = drag;
    drag = null;
    snapLines = {};
    if (changed) (cancelled ? cancel : finish)(before);
    else draw();
  }

  overlay.addEventListener('pointerup', stop);
  overlay.addEventListener('pointercancel', event => stop(event, true));
  overlay.addEventListener('lostpointercapture', event => stop(event, true));
  new ResizeObserver(draw).observe(viewport);
  return { draw, isDragging: () => Boolean(drag) };
}
