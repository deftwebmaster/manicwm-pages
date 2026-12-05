import { element, changeFormat, blankSide, newProject, SAMPLE } from './model.js';

export const PALETTES = {
  Tide: ['#f1f7f6', '#a3bec0', '#83e5d2', '#11282f'],
  Ink: ['#161616', '#505050', '#9b6b3e', '#faf8f2'],
  Citrus: ['#202113', '#42452a', '#d3ec62', '#f5f3dc'],
  Coast: ['#192d55', '#455e7a', '#d97c56', '#edf4fa'],
  Bloom: ['#522b41', '#74435e', '#df9eb9', '#fff0f2']
};
export const FONT_PAIRS = {
  'Studio sans': ['Syne', 'DM Sans'],
  'Editorial serif': ['Lora', 'DM Sans'],
  'Condensed & mono': ['Barlow Condensed', 'JetBrains Mono'],
  'Modern mono': ['Syne', 'JetBrains Mono']
};

const templates = [];
function template(id, name, style, colors, fonts, layout) {
  templates.push({ id, name, style, colors, fonts, layout });
}

template('tide', 'Northline', 'Modern dark', PALETTES.Tide, FONT_PAIRS['Studio sans'], ({ text, rect, ring, qr }) => ({
  front: [
    ring(326, 100, 260, 'accent', .19), ring(326, 100, 228, 'accent', .24),
    ring(326, 100, 184, 'accent', .31), ring(326, 100, 148, 'accent', .43),
    ring(326, 100, 112, 'accent', .57), ring(326, 100, 76, 'accent', .8),
    rect(33, 36, 14, 14, 'accent', { rotation: 45 }),
    text('business', 27, 61, 237, 28, 'primary', { weight: 800, y: 89, maxLines: 2 }),
    text('tagline', 29, 124, 185, 11.5, 'accent', { spacing: 1.1, upper: true }),
    rect(76, 161, 94, 1, 'secondary', { opacity: .44 }),
    text('website', 29, 166, 155, 10, 'secondary')
  ],
  back: [
    ring(333, 100, 236, 'accent', .13), ring(333, 100, 182, 'accent', .23),
    rect(43, 32, 29, 2, 'accent'),
    text('name', 28, 50, 205, 25, 'primary', { weight: 800 }),
    text('role', 29, 82, 195, 12, 'accent'),
    text('email', 29, 122, 195, 11, 'primary'), text('phone', 29, 139, 175, 11, 'secondary'),
    text('website', 29, 156, 175, 11, 'secondary'),
    qr(273, 111, 78)
  ]
}));

template('minimal', 'Stillroom', 'Minimal monochrome', ['#171717', '#515151', '#7b7b70', '#f8f7f3'], FONT_PAIRS['Studio sans'], ({ text, rect }) => ({
  front: [
    rect(175, 55, 31, 1.5, 'primary'), text('business', 25, 77, 300, 34, 'primary', { align: 'center', weight: 700 }),
    text('tagline', 25, 123, 300, 11, 'secondary', { align: 'center', upper: true, spacing: 1.2 })
  ],
  back: [
    text('name', 27, 32, 280, 25, 'primary', { weight: 800 }), text('role', 29, 64, 270, 11, 'secondary'),
    rect(175, 100, 292, 1, 'accent'), text('email', 29, 117, 280, 11, 'primary'),
    text('phone', 29, 135, 280, 11, 'primary'), text('website', 29, 153, 280, 11, 'primary')
  ]
}));

template('signal', 'Daybreak', 'Bold creative', ['#28204c', '#3d2b62', '#f99073', '#d7c8ff'], ['Barlow Condensed', 'DM Sans'], ({ text, rect, ellipse, literal }) => ({
  front: [
    ellipse(305, -12, 214, 214, 'accent'), rect(172, 152, 403, 23, 'accent', { rotation: -9 }),
    text('business', 27, 31, 294, 60, 'primary', { upper: true, weight: 700, leading: .83, maxLines: 2, y: 80 }),
    text('tagline', 82, 144, 239, 16, 'primary', { weight: 700, align: 'right', rotation: -9 })
  ],
  back: [
    rect(82, 109, 196, 248, 'accent', { rotation: -8 }), literal('✦', 16, 27, 150, 63, 'primary'),
    text('name', 191, 33, 141, 28, 'primary', { weight: 700 }), text('role', 191, 69, 141, 11, 'secondary'),
    text('email', 191, 111, 141, 10.8, 'primary'), text('website', 191, 130, 141, 10.8, 'primary'),
    text('social', 191, 150, 141, 10.8, 'primary')
  ]
}));

template('ledger', 'Ledger', 'Corporate professional', ['#192743', '#456179', '#d3e6f5', '#f9fafc'], ['DM Sans', 'DM Sans'], ({ text, rect, icon }) => ({
  front: [
    rect(175, 32, 400, 89, 'primary'), text('business', 27, 21, 293, 26, 'background', { weight: 800 }),
    text('name', 27, 92, 290, 22, 'primary', { weight: 700 }), text('role', 28, 122, 290, 12, 'secondary'),
    rect(175, 185, 400, 14, 'accent')
  ],
  back: [
    rect(56, 100, 142, 240, 'primary'), text('business', 18, 54, 95, 20, 'background', { weight: 800 }),
    icon('email', 151, 54, 13, 'primary'), text('email', 166, 46, 169, 11, 'primary'),
    icon('phone', 151, 83, 13, 'primary'), text('phone', 166, 75, 169, 11, 'primary'),
    icon('website', 151, 113, 13, 'primary'), text('website', 166, 105, 169, 11, 'primary'),
    icon('address', 151, 144, 13, 'primary'), text('address', 166, 136, 169, 11, 'primary')
  ]
}));

template('gilt', 'Gilt & Grain', 'Luxury editorial', ['#f5e9cf', '#d7c29f', '#b38e54', '#2d231e'], FONT_PAIRS['Editorial serif'], ({ text, rect, literal }) => ({
  front: [
    rect(175, 100, 318, 168, null, { stroke: 'accent', strokeWidth: .85 }),
    literal('✧', 30, 38, 290, 22, 'accent', { align: 'center' }),
    text('business', 25, 74, 300, 32, 'primary', { align: 'center', weight: 500 }),
    text('tagline', 25, 123, 300, 10, 'secondary', { align: 'center', upper: true, spacing: 1.2 })
  ],
  back: [
    rect(175, 100, 318, 168, null, { stroke: 'accent', strokeWidth: .85 }),
    text('name', 26, 38, 298, 24, 'primary', { align: 'center', weight: 500 }),
    text('role', 26, 77, 298, 10, 'secondary', { align: 'center', spacing: 1.1, upper: true }),
    rect(175, 108, 78, .85, 'accent'), text('email', 26, 120, 298, 11, 'primary', { align: 'center' }),
    text('website', 26, 139, 298, 11, 'primary', { align: 'center' })
  ]
}));

template('terminal', 'Terminal', 'Tech & digital', ['#e7f0ff', '#a9c0e5', '#7eb6ff', '#171c3d'], FONT_PAIRS['Modern mono'], ({ text, rect, literal, ellipse }) => ({
  front: [
    rect(175, 97, 300, 148, null, { stroke: 'accent', radius: 11, strokeWidth: 1 }),
    rect(175, 44, 280, 1, 'accent', { opacity: .6 }),
    ellipse(40, 33, 4, 4, 'accent'), ellipse(49, 33, 4, 4, 'accent'), ellipse(58, 33, 4, 4, 'accent'), literal('>_', 38, 61, 60, 24, 'accent', { fontRole: 'body' }),
    text('business', 37, 95, 274, 28, 'primary', { weight: 800 }), text('tagline', 39, 135, 270, 11, 'secondary')
  ],
  back: [
    rect(175, 100, 300, 148, null, { stroke: 'accent', radius: 11, strokeWidth: 1 }),
    text('role', 43, 39, 264, 10, 'accent', { upper: true }), text('name', 43, 57, 264, 24, 'primary'),
    rect(175, 101, 264, 1, 'accent', { opacity: .55 }), text('email', 43, 112, 264, 11, 'primary'),
    text('website', 43, 132, 264, 11, 'secondary'), text('social', 43, 150, 264, 10, 'secondary')
  ]
}));

template('fieldwork', 'Fieldwork', 'Local service', ['#2d2c1f', '#5d5943', '#e8b447', '#fff6dd'], FONT_PAIRS['Condensed & mono'], ({ text, rect, triangle, icon }) => ({
  front: [
    rect(175, 133, 380, 166, 'accent'), triangle(52, 31, 29, 25, 'primary'),
    text('tagline', 81, 20, 244, 11, 'secondary', { upper: true }),
    text('business', 28, 74, 295, 52, 'primary', { upper: true, weight: 700, leading: .88 }),
    text('phone', 29, 149, 294, 14, 'primary', { weight: 700 })
  ],
  back: [
    rect(175, 167, 380, 100, 'accent'), text('name', 26, 23, 298, 35, 'primary', { weight: 700 }),
    text('role', 28, 66, 281, 12, 'secondary'), icon('phone', 36, 140, 15, 'primary'),
    text('phone', 52, 132, 272, 13, 'primary'), icon('website', 36, 163, 15, 'primary'),
    text('website', 52, 155, 272, 13, 'primary')
  ]
}));

template('meadow', 'Meadow', 'Organic & approachable', ['#25433b', '#4d6856', '#b2c48a', '#f1f3df'], FONT_PAIRS['Editorial serif'], ({ text, ellipse }) => ({
  front: [
    ellipse(315, 94, 90, 174, 'accent', { rotation: 27 }),
    ellipse(333, 27, 57, 86, 'secondary', { rotation: -24 }),
    ellipse(294, 174, 52, 86, 'secondary', { rotation: 28 }),
    text('business', 25, 55, 223, 33, 'primary', { weight: 500 }),
    text('tagline', 27, 121, 209, 12, 'secondary')
  ],
  back: [
    ellipse(35, 188, 114, 165, 'accent', { rotation: -39 }),
    ellipse(38, 204, 40, 117, 'secondary', { rotation: 14 }),
    text('name', 111, 37, 212, 24, 'primary', { align: 'right' }),
    text('role', 111, 72, 212, 11, 'secondary', { align: 'right' }),
    text('email', 104, 114, 219, 11, 'primary', { align: 'right' }),
    text('website', 111, 138, 212, 11, 'secondary', { align: 'right' })
  ]
}));

template('facet', 'Facet', 'Geometric contemporary', PALETTES.Coast, ['Syne', 'JetBrains Mono'], ({ text, rect, triangle }) => ({
  front: [
    triangle(258, 89, 305, 256, 'primary', { rotation: 35 }), triangle(323, 79, 126, 193, 'accent', { rotation: 27 }),
    rect(122, 118, 224, 108, 'background'),
    text('business', 27, 84, 193, 25, 'primary', { weight: 800 }),
    text('tagline', 28, 139, 187, 10.8, 'secondary')
  ],
  back: [
    triangle(14, 177, 121, 133, 'accent', { rotation: 46 }),
    text('name', 99, 35, 224, 27, 'primary', { align: 'right', weight: 800 }),
    text('role', 99, 71, 224, 11, 'secondary', { align: 'right' }),
    rect(271, 105, 104, 1, 'accent'),
    text('email', 99, 118, 224, 11, 'primary', { align: 'right' }),
    text('phone', 99, 135, 224, 11, 'primary', { align: 'right' }),
    text('website', 99, 152, 224, 11, 'primary', { align: 'right' })
  ]
}));

template('link', 'Handshake', 'QR-first networking', ['#202113', '#42452a', '#c4df56', '#f5f3dc'], FONT_PAIRS['Studio sans'], ({ text, rect, qr, literal }) => ({
  front: [
    rect(271, 100, 185, 235, 'accent'), qr(265, 94, 124),
    literal('SCAN TO CONNECT', 198, 161, 134, 10, 'primary', { align: 'center', spacing: .8, weight: 700 }),
    text('name', 26, 42, 153, 28, 'primary', { weight: 800, y: 66, maxLines: 2 }), text('role', 27, 102, 153, 11, 'secondary'),
    text('business', 27, 144, 144, 11, 'primary', { weight: 700 })
  ],
  back: [
    rect(175, 100, 328, 175, 'accent', { radius: 24 }), text('business', 28, 49, 294, 32, 'primary', { align: 'center', weight: 800 }),
    text('email', 32, 115, 286, 11, 'primary', { align: 'center' }),
    text('website', 32, 138, 286, 11, 'primary', { align: 'center' })
  ]
}));

export const TEMPLATES = [...templates, { id: 'blank', name: 'Blank canvas', style: 'Start from scratch' }];

export function applyTemplate(project, id) {
  const selected = TEMPLATES.find(template => template.id === id);
  const { format, orientation } = project;
  project.format = 'us';
  project.orientation = 'landscape';
  if (!selected.layout) {
    project.sides = { front: blankSide(), back: blankSide() };
  } else {
    const [primary, secondary, accent, background] = selected.colors;
    const [heading, body] = selected.fonts;
    project.brand = { ...project.brand, primary, secondary, accent, background, heading, body };
    const color = role => role ? project.brand[role] : null;
    const literal = (content, left, top, w, size, role, options = {}) => {
      const fontRole = options.fontRole ?? (size >= 19 ? 'heading' : 'body');
      return element('text', {
        x: left + w / 2, y: top + size * .63, w, size, text: content, color: color(role), maxLines: 1,
        colorRole: role, fontRole, font: project.brand[fontRole], ...options
      });
    };
    const shape = type => (x, y, w, h, role, options = {}) => element(type, {
      ...options, x, y, w, h, fill: color(role), colorRole: role,
      ...(options.stroke ? { stroke: color(options.stroke), strokeRole: options.stroke } : {}),
      decorative: true, locked: true
    });
    const rect = shape('rect');
    const ellipse = shape('ellipse');
    const layouts = selected.layout({
      literal, rect, ellipse, triangle: shape('triangle'),
      text: (field, left, top, w, size, role, options) => literal(SAMPLE[field], left, top, w, size, role, { ...options, field }),
      ring: (x, y, size, role, opacity) => ellipse(x, y, size, size, null, { stroke: role, strokeWidth: 1.2, opacity }),
      qr: (x, y, w) => element('qr', { x, y, w, h: w, mode: 'url', value: 'https://northline.example', businessWebsite: true }),
      icon: (icon, x, y, size, role) => element('icon', { icon, x, y, w: size, h: size, color: color(role), colorRole: role })
    });
    project.sides = {
      front: { background, backgroundRole: 'background', elements: layouts.front },
      back: { background, backgroundRole: 'background', elements: layouts.back }
    };
  }
  changeFormat(project, format, orientation);
}

export function starterProject() {
  const project = newProject();
  applyTemplate(project, 'tide');
  return project;
}

export function applyBrand(project) {
  const { brand } = project;
  for (const side of Object.values(project.sides)) {
    side.background = brand.background;
    for (const item of side.elements) {
      if (item.fontRole) {
        item.font = brand[item.fontRole];
        if (item.font === 'Lora') item.weight = Math.min(item.weight, 700);
      }
      if (item.colorRole) item[item.type === 'text' || item.type === 'icon' ? 'color' : 'fill'] = brand[item.colorRole];
      if (item.strokeRole) item.stroke = brand[item.strokeRole];
      if (item.brandLogo && brand.logo) item.asset = brand.logo;
    }
  }
}
