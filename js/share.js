// สร้างรูปสกอร์การ์ด แบบแนวนอน 16:9 หรือแนวตั้งสัดส่วนจอมือถือ (ใส่รูปก๊วนได้) แล้วแชร์ผ่านเมนูแชร์ของมือถือ หรือบันทึกเป็นไฟล์
import { SCORE_KINDS, fmtOver, openNote, standings, halfLabels } from './group.js';

export const LAYOUTS = [
  { v: 'landscape', th: 'แนวนอน' },
  { v: 'portrait', th: 'แนวตั้ง' },
];

const C = {
  bg: '#ffffff', page: '#eef3ef', ink: '#16241c', muted: '#6b7a71', faint: '#a3aea8',
  line: '#d9e2dc', grid: '#e7ede9', alt: '#f6f9f7', sumBg: '#edf3ef',
  brand: '#13693f', brand2: '#1f8a55', deep: '#0b3f26', brandSoft: '#e2f1e8', head: '#16241c',
  red: '#d7263d', redSoft: '#fde6e9', blue: '#1d5fd1', gold: '#c99700', goldInk: '#8a6f00', goldSoft: '#fbf1d8',
  bogey: '#8c9a92', mess: '#5d6a63', graySoft: '#edf0ee',
};
const FONT = '"IBM Plex Sans Thai", "Noto Sans Thai", "Leelawadee UI", Tahoma, sans-serif';
const SCALE = 2;
const AVATAR = ['#13693f', '#1d5fd1', '#c2410c', '#7c3aed', '#b45309', '#0e7490'];
const KINDS_BEST_FIRST = [...SCORE_KINDS].reverse();
const SAMPLE = { hio: 1, albatross: 2, eagle: 3, birdie: 3, par: 4, bogey: 5, double: 6, mess: 8 };
const TONE = {
  pos: [C.brandSoft, C.brand], neg: [C.redSoft, C.red], zero: [C.graySoft, C.muted],
  lead: [C.goldSoft, C.goldInk], plain: [C.graySoft, C.ink],
};

// ---------- เครื่องมือวาด ----------

function pen(g) {
  const font = (size, weight) => { g.font = `${weight} ${size}px ${FONT}`; };
  // บางเครื่องวัดความกว้างอักษรไทยได้ 0 (ฟอนต์แยกช่วงอักขระ) ทำให้จัดกลาง/ชิดขวาเพี้ยน จึงประมาณจากจำนวนตัวอักษรแทน
  const estimate = (s, size) => [...s].filter((ch) => !/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(ch)).length * size * 0.56;
  const width = (s, size = 16, weight = 400) => {
    font(size, weight);
    const str = String(s);
    const w = g.measureText(str).width;
    const est = estimate(str, size);
    return w >= est * 0.5 ? w : est;
  };
  // ย่อตัวอักษรลงได้ถึง 3/4 ถ้ายังยาวเกินค่อยตัดท้ายด้วย …
  const fit = (s, maxW, size, weight) => {
    const min = Math.round(size * 0.75);
    let z = size;
    while (z > min && width(s, z, weight) > maxW) z -= 1;
    if (width(s, z, weight) <= maxW) return [s, z];
    let t = s;
    while (t.length > 1 && width(`${t}…`, z, weight) > maxW) t = t.slice(0, -1);
    return [`${t}…`, z];
  };
  const text = (s, x, y, { size = 16, weight = 400, color = C.ink, align = 'center', maxW = 0 } = {}) => {
    let str = String(s), z = size;
    if (maxW) [str, z] = fit(str, maxW, size, weight);
    // จัดตำแหน่งเอง ไม่พึ่ง textAlign ของเบราว์เซอร์
    const w = align === 'left' ? 0 : width(str, z, weight);
    font(z, weight);
    g.fillStyle = color;
    g.textAlign = 'left';
    g.fillText(str, align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, y);
  };
  const box = (x, y, w, h, r, fill, stroke) => {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  };
  const line = (x1, y1, x2, y2, color = C.grid, w = 1) => {
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };
  const fill = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  return { g, text, width, box, line, fill };
}

// ใช้วัดขนาดตัวอักษรก่อนรู้ขนาดรูปจริง
const measurer = () => pen(document.createElement('canvas').getContext('2d'));

function newCanvas(W, H) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(H * SCALE);
  const g = canvas.getContext('2d');
  g.scale(SCALE, SCALE);
  g.textBaseline = 'middle';
  return { canvas, p: pen(g) };
}

// เครื่องหมายแบบสกอร์การ์ดกอล์ฟ: วงกลม = ต่ำกว่าพาร์ สี่เหลี่ยม = เกินพาร์ คืนสีตัวเลขที่เหมาะกับพื้น
function mark(p, kind, x, y, r) {
  const { g } = p;
  const ring = (rad) => { g.strokeStyle = kind === 'birdie' ? C.red : C.gold; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.stroke(); };
  const sq = (half, color) => { g.strokeStyle = color; g.lineWidth = 1.6; g.strokeRect(x - half, y - half, half * 2, half * 2); };
  switch (kind) {
    case 'hio': g.fillStyle = C.red; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); return '#ffffff';
    case 'albatross':
    case 'eagle': ring(r); ring(r - 4.5); return C.ink;
    case 'birdie': ring(r); return C.red;
    case 'par': return C.blue;
    case 'bogey': sq(r - 2, C.bogey); return C.ink;
    case 'double': sq(r - 1.5, C.goldInk); sq(r - 5.5, C.goldInk); return C.ink;
    case 'mess': p.fill(x - (r - 1.5), y - (r - 1.5), (r - 1.5) * 2, (r - 1.5) * 2, C.mess); return '#ffffff';
    default: return C.ink;
  }
}

function scoreCell(p, c, x, y, r, size) {
  if (!c) return;
  if (!c.final) { p.text(c.strokes, x, y + 1, { size, color: C.faint }); return; }
  const ink = mark(p, c.kind, x, y, r);
  p.text(c.strokes, x, y + 1, { size, weight: c.kind && c.kind !== 'bogey' ? 700 : 600, color: ink });
}

function avatar(p, name, i, x, y, r) {
  p.g.fillStyle = AVATAR[i % AVATAR.length];
  p.g.beginPath(); p.g.arc(x, y, r, 0, Math.PI * 2); p.g.fill();
  const first = [...String(name).trim()].find((ch) => /[\p{L}\p{N}]/u.test(ch) && !/[ัิ-ฺเ-๎]/.test(ch)) || '?';
  p.text(first.toUpperCase(), x, y + 1, { size: Math.round(r * 1.05), weight: 700, color: '#ffffff' });
}

// ไอคอนธงบนกรีน
function flag(g, x, y, r) {
  const px = x - r * 0.18;
  g.fillStyle = C.deep;
  g.beginPath(); g.ellipse(x, y + r * 0.5, r * 0.46, r * 0.13, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = C.head; g.lineWidth = Math.max(1.5, r * 0.08); g.lineCap = 'round';
  g.beginPath(); g.moveTo(px, y + r * 0.5); g.lineTo(px, y - r * 0.58); g.stroke();
  g.fillStyle = C.red;
  g.beginPath(); g.moveTo(px, y - r * 0.58); g.lineTo(px + r * 0.62, y - r * 0.38); g.lineTo(px, y - r * 0.16); g.closePath(); g.fill();
}

const thaiDate = (iso) => {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  if (!y) return '';
  return new Date(y, m - 1, d).toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
};

const shortName = (s, n = 9) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : s);

// ตัวเลขเด่นมุมขวาของหัวรูป
function headline(grid) {
  const ps = grid.players;
  const t = grid.total;
  if (ps.length === 1) {
    const b = t.byPlayer[ps[0].id];
    if (b.count) return { label: 'สกอร์รวม', big: b.strokes, small: b.over != null ? fmtOver(b.over) : '' };
  } else if (ps.every((pl) => t.byPlayer[pl.id].count === grid.rows.length && grid.rows.length)) {
    const best = Math.min(...ps.map((pl) => t.byPlayer[pl.id].strokes));
    const names = ps.filter((pl) => t.byPlayer[pl.id].strokes === best).map((pl) => shortName(pl.name, 8));
    return { label: 'ต่ำสุดในก๊วน', big: best, small: names.join(', ') };
  }
  return t.par ? { label: `${grid.rows.length} หลุม`, big: t.par, small: 'พาร์' } : null;
}

function headerBand(p, W, h, { round, grid }, { compact = false, headline: showHl = !compact } = {}) {
  const { g } = p;
  const grad = g.createLinearGradient(0, 0, W, h);
  grad.addColorStop(0, C.deep);
  grad.addColorStop(1, C.brand2);
  p.fill(0, 0, W, h, grad);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.beginPath(); g.arc(W - h * 0.4, -h * 0.15, h * 0.95, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(W - h * 1.6, h * 1.25, h * 0.6, 0, Math.PI * 2); g.fill();

  const pad = compact ? 16 : 28;
  const lr = compact ? 22 : 30;
  const lx = pad + lr, ly = h / 2;
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(lx, ly, lr, 0, Math.PI * 2); g.fill();
  flag(g, lx, ly, lr);

  let reserve = 0;
  const hl = showHl && headline(grid);
  if (hl) {
    const bigW = p.width(hl.big, 46, 700);
    const smallW = hl.small ? p.width(hl.small, 17, 600) + 10 : 0;
    reserve = Math.max(bigW + smallW, p.width(hl.label, 14, 600)) + 24;
    p.text(hl.label, W - pad, ly - 26, { size: 14, weight: 600, color: 'rgba(255,255,255,0.75)', align: 'right' });
    p.text(hl.big, W - pad, ly + 10, { size: 46, weight: 700, color: '#ffffff', align: 'right' });
    if (hl.small) p.text(hl.small, W - pad - bigW - 10, ly + 16, { size: 17, weight: 600, color: 'rgba(255,255,255,0.85)', align: 'right' });
  }
  const tx = lx + lr + (compact ? 12 : 18);
  const maxW = W - tx - pad - reserve;
  const sub = [
    thaiDate(round.played_at), round.province_snapshot,
    round.tee_name ? `แท่น${round.tee_name}` : '', grid.players.length > 1 ? `${grid.players.length} คน` : '',
  ].filter(Boolean).join(' · ');
  p.text(round.course_name_snapshot || 'สกอร์การ์ด', tx, ly - (compact ? 11 : 15), { size: compact ? 20 : 30, weight: 700, color: '#ffffff', align: 'left', maxW });
  p.text(sub, tx, ly + (compact ? 14 : 20), { size: compact ? 13 : 17, color: 'rgba(255,255,255,0.85)', align: 'left', maxW });
}

function footer(p, W, y, pad, note = '') {
  const stamp = new Date().toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  p.text('ParUp TH', pad, y, { size: 15, weight: 700, color: C.brand, align: 'left' });
  if (note) p.text(note, pad + 90, y, { size: 13, weight: 600, color: C.red, align: 'left', maxW: W - pad * 2 - 90 - 190 });
  p.text(stamp, W - pad, y, { size: 12, color: C.muted, align: 'right' });
}

// สกอร์รวมที่ยังไม่ครบทุกหลุม ติด * (อธิบายท้ายรูป)
// ยอดรวม/ครึ่งรอบที่ยังไม่ครบทุกหลุมของช่วงนั้น มี * (หลุมที่ยังไม่จบหรือไม่มีสกอร์ไม่นับ)
const totalText = (grid, b, _pid, part) => (!b.count ? '–' : b.count < (part.holes ?? grid.rows.length) ? `${b.strokes}*` : b.strokes);

// ---------- เกม (ชิปผลของแต่ละคน ตัดขึ้นบรรทัดใหม่ตามความกว้าง) ----------

function layoutGames(p, games, width) {
  const inner = width - 36;
  const items = [];
  let h = 0;
  for (const gm of games) {
    const chips = [];
    let x = 0, row = 0;
    for (const it of gm.items) {
      const label = `${it.name} ${it.value}`;
      const w = Math.min(inner, p.width(label, 14, 600) + 26);
      if (x > 0 && x + w > inner) { x = 0; row++; }
      chips.push({ ...it, label, dx: x, row, w });
      x += w + 8;
    }
    const gh = 28 + (row + 1) * 38;
    items.push({ title: gm.title, chips, dy: h });
    h += gh + 4;
  }
  return { items, h: 50 + h + 8 };
}

function drawGames(p, lay, x0, y0, w, h = lay.h) {
  p.box(x0, y0, w, h, 14, C.bg, C.line);
  p.text('เกมในก๊วน', x0 + 18, y0 + 26, { size: 16, weight: 700, color: C.brand, align: 'left' });
  for (const gm of lay.items) {
    const gy = y0 + 50 + gm.dy;
    p.text(gm.title, x0 + 18, gy + 10, { size: 14, weight: 700, align: 'left', maxW: w - 36 });
    for (const ch of gm.chips) {
      const cx = x0 + 18 + ch.dx, cy = gy + 26 + ch.row * 38;
      const [bg, ink] = TONE[ch.tone] || TONE.plain;
      p.box(cx, cy, ch.w, 30, 15, bg);
      p.text(ch.label, cx + ch.w / 2, cy + 16, { size: 14, weight: 600, color: ink, maxW: ch.w - 16 });
    }
  }
}

const kindsIn = (grid) => KINDS_BEST_FIRST.filter((k) => grid.players.some((pl) => grid.counts[pl.id][k.v] > 0));

function kindIcon(p, k, x, y) {
  const ink = mark(p, k.v, x, y, 11);
  p.text(SAMPLE[k.v], x, y + 1, { size: 12, weight: 700, color: ink });
}

// ---------- แผงด้านล่าง ----------

function panelTitle(p, title, x, y) {
  p.text(title, x + 18, y + 26, { size: 16, weight: 700, color: C.brand, align: 'left' });
}

// ตารางจำนวนสกอร์แต่ละแบบ: ผู้เล่นเป็นแถว แบบสกอร์เป็นคอลัมน์ (แถวยืดตามความสูงแผง)
function drawCounts(p, grid, kinds, x0, y0, w, h) {
  const ps = grid.players;
  p.box(x0, y0, w, h, 14, C.bg, C.line);
  panelTitle(p, 'สรุปสกอร์', x0, y0);
  const nameW = Math.min(190, w * 0.36);
  const kw = (w - nameW - 12) / kinds.length;
  const kx = (j) => x0 + nameW + kw * j + kw / 2;
  kinds.forEach((k, j) => {
    kindIcon(p, k, kx(j), y0 + 62);
    p.text(k.th, kx(j), y0 + 88, { size: 12, weight: 600, color: C.muted, maxW: kw - 6 });
  });
  const rowH = Math.max(32, Math.min(52, (h - 108) / ps.length));
  const size = rowH >= 44 ? 20 : 16;
  let ry = y0 + 100;
  ps.forEach((pl, i) => {
    p.line(x0 + 12, ry, x0 + w - 12, ry);
    const my = ry + rowH / 2;
    avatar(p, pl.name, i, x0 + 29, my, 11);
    p.text(pl.name, x0 + 48, my + 1, { size: 15, weight: 600, align: 'left', maxW: nameW - 56 });
    kinds.forEach((k, j) => {
      const n = grid.counts[pl.id][k.v];
      p.text(n || '·', kx(j), my + 1, { size, weight: n ? 700 : 400, color: n ? C.ink : C.faint });
    });
    ry += rowH;
  });
}

// การ์ดตัวเลขเป็นช่อง ๆ (ใช้กับสรุปสกอร์คนเดียวและไฮไลต์รอบ) ช่องยืดตามพื้นที่
function drawTiles(p, title, tiles, x0, y0, w, h, maxCols = 4) {
  p.box(x0, y0, w, h, 14, C.bg, C.line);
  panelTitle(p, title, x0, y0);
  const cols = Math.min(maxCols, tiles.length);
  const rows = Math.ceil(tiles.length / cols);
  const gap = 10;
  const tw = (w - 36 - gap * (cols - 1)) / cols;
  const th = Math.max(64, Math.min(150, (h - 52 - 18 - gap * (rows - 1)) / rows));
  const vs = Math.round(Math.max(24, Math.min(46, th * 0.36)));
  const top = y0 + 52 + Math.max(0, (h - 52 - 18 - (th * rows + gap * (rows - 1))) / 2);
  tiles.forEach((t, i) => {
    const tx = x0 + 18 + (i % cols) * (tw + gap);
    const ty = top + Math.floor(i / cols) * (th + gap);
    p.box(tx, ty, tw, th, 12, C.alt);
    if (t.kind) {
      kindIcon(p, { v: t.kind }, tx + 24, ty + 22);
      p.text(t.label, tx + 42, ty + 23, { size: 13, weight: 600, color: C.muted, align: 'left', maxW: tw - 50 });
    } else {
      p.text(t.label, tx + 14, ty + 23, { size: 13, weight: 600, color: C.muted, align: 'left', maxW: tw - 24 });
    }
    const vy = ty + 23 + (th - 23) / 2 + (t.sub ? -6 : 0);
    p.text(t.value, tx + tw / 2, vy, { size: vs, weight: 700, color: t.color || C.ink, maxW: tw - 16 });
    if (t.sub) p.text(t.sub, tx + tw / 2, vy + vs * 0.62 + 8, { size: 12, color: C.muted, maxW: tw - 16 });
  });
}

// อันดับในก๊วน (ใช้เมื่อไม่มีเกมและไม่มีรูป)
function drawLeader(p, grid, x0, y0, w, h) {
  p.box(x0, y0, w, h, 14, C.bg, C.line);
  panelTitle(p, 'อันดับในก๊วน', x0, y0);
  const list = standings(grid);
  const rowH = Math.max(36, Math.min(64, (h - 62) / Math.max(list.length, 1)));
  list.forEach((x, k) => {
    const rank = x.rank;
    const my = y0 + 52 + k * rowH + rowH / 2;
    if (k) p.line(x0 + 12, my - rowH / 2, x0 + w - 12, my - rowH / 2);
    p.box(x0 + 18, my - 13, 26, 26, 13, rank === 1 ? C.goldSoft : C.graySoft);
    p.text(rank ?? '–', x0 + 31, my + 1, { size: 14, weight: 700, color: rank === 1 ? C.goldInk : C.muted });
    avatar(p, x.pl.name, x.i, x0 + 70, my, 14);
    p.text(x.pl.name, x0 + 94, rank ? my + 1 : my - 8, { size: 17, weight: 700, align: 'left', maxW: w - 94 - 150 });
    if (!rank) p.text(`จด ${x.b.count} หลุม ไม่จัดอันดับ`, x0 + 94, my + 13, { size: 12, color: C.muted, align: 'left', maxW: w - 94 - 150 });
    p.text(totalText(grid, x.b, x.pl.id, grid.total), x0 + w - 96, my + 1, { size: 22, weight: 700 });
    if (x.b.over != null) p.text(fmtOver(x.b.over), x0 + w - 40, my + 1, { size: 15, weight: 700, color: x.b.over < 0 ? C.red : x.b.over === 0 ? C.blue : C.muted });
  });
}

// ---------- รูปก๊วน ----------
// ตำแหน่งรูปในกรอบกว้าง w สูง h ตามที่ผู้ใช้ปรับ: cx, cy = จุดของรูป (0–1) ที่อยู่กลางกรอบ
// zoom 1 = เต็มกรอบพอดี, น้อยกว่า 1 ย่อลงได้จนเห็นทั้งรูป (ขอบที่เหลือเติมด้วยรูปเดียวกันแบบเบลอ)
// ใช้สูตรเดียวกันทั้งตอนวาดรูปและในหน้าปรับตำแหน่ง ให้เห็นตรงกันทุกพิกเซล
export const MAX_ZOOM = 4;
export function photoPlacement(iw, ih, w, h, crop = {}) {
  const cover = Math.max(w / iw, h / ih);
  const minZoom = Math.min(w / iw, h / ih) / cover;
  const zoom = Math.min(MAX_ZOOM, Math.max(minZoom, Number(crop.zoom) || 1));
  const s = cover * zoom;
  const dw = iw * s, dh = ih * s;
  const place = (box, d, c) => (d <= box ? (box - d) / 2 : Math.min(0, Math.max(box - d, box / 2 - c * d)));
  const x = place(w, dw, crop.cx ?? 0.5), y = place(h, dh, crop.cy ?? 0.5);
  return {
    x, y, w: dw, h: dh, zoom, minZoom,
    // จุดกลางจริงหลังชนขอบ (ใช้เก็บค่า จะได้ไม่มีช่วงลากแล้วไม่ขยับ)
    cx: (w / 2 - x) / dw, cy: (h / 2 - y) / dh,
    fits: dw >= w - 0.5 && dh >= h - 0.5,
  };
}

// พื้นหลังเบลอจากรูปเดียวกัน: ย่อให้เล็กมากแล้วขยายกลับ (ใช้ได้ทุกเบราว์เซอร์ รวม Safari)
function blurredFill(g, img, iw, ih, x0, y0, w, h) {
  const small = document.createElement('canvas');
  const k = 28 / Math.max(w, h);
  small.width = Math.max(2, Math.round(w * k));
  small.height = Math.max(2, Math.round(h * k));
  const pl = photoPlacement(iw, ih, small.width, small.height, { zoom: 1.15 });
  small.getContext('2d').drawImage(img, pl.x, pl.y, pl.w, pl.h);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, x0, y0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(x0, y0, w, h);
}

function drawPhoto(p, img, x0, y0, w, h, r = 16, crop = {}) {
  const { g } = p;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const pl = photoPlacement(iw, ih, w, h, crop);
  g.save();
  p.box(x0, y0, w, h, r, C.graySoft);
  g.clip();
  if (!pl.fits) blurredFill(g, img, iw, ih, x0, y0, w, h);
  g.drawImage(img, x0 + pl.x, y0 + pl.y, pl.w, pl.h);
  g.restore();
  p.box(x0, y0, w, h, r, null, 'rgba(0,0,0,0.08)');
}

// ไฮไลต์รอบของผู้เล่นคนเดียว
// halves/kinds = false: ไม่ใส่ OUT/IN และพาร์หรือดีกว่า/ดับเบิ้ลขึ้นไป (รูปแนวตั้งมีในตารางและสรุปสกอร์แล้ว)
function highlightTiles(grid, stats, { halves = true, kinds = true } = {}) {
  const id = grid.players[0].id;
  const b = (part) => part.byPlayer[id];
  const tiles = [];
  if (halves && b(grid.front).count && b(grid.back).count) {
    const [l1, l2] = (grid.half ?? 9) === 9 ? ['9 แรก', '9 หลัง'] : halfLabels(grid.half);
    tiles.push({ label: `OUT (${l1})`, value: b(grid.front).strokes, sub: fmtOver(b(grid.front).over) });
    tiles.push({ label: `IN (${l2})`, value: b(grid.back).strokes, sub: fmtOver(b(grid.back).over) });
  }
  const c = grid.counts[id];
  const parOrBetter = c.par + c.birdie + c.eagle + c.albatross + c.hio;
  if (kinds && (parOrBetter || c.double || c.mess)) {
    tiles.push({ label: 'พาร์หรือดีกว่า', value: parOrBetter, sub: 'หลุม', color: parOrBetter ? C.blue : C.ink });
    tiles.push({ label: 'ดับเบิ้ลขึ้นไป', value: c.double + c.mess, sub: 'หลุม' });
  }
  if (stats) {
    tiles.push({ label: 'พัต', value: stats.putts, sub: `${(stats.putts / stats.holes).toFixed(1)} ต่อหลุม` });
    tiles.push({ label: 'ออนกรีนตามพาร์', value: `${stats.gir}/${stats.holes}`, sub: 'GIR' });
    if (stats.firOf) tiles.push({ label: 'ทีออฟออกแฟร์เวย์', value: `${stats.fir}/${stats.firOf}`, sub: 'หลุมพาร์ 4–5' });
    tiles.push({ label: 'ลูกโทษ', value: stats.pen, sub: 'สโตรก', color: stats.pen ? C.red : C.ink });
  }
  return tiles.slice(0, 8);
}

const countTiles = (grid, kinds) => kinds.map((k) => ({ kind: k.v, label: k.th, value: grid.counts[grid.players[0].id][k.v] }));

// ---------- แนวนอน 16:9: หลุมเป็นคอลัมน์ ผู้เล่นเป็นแถว เหมือนสกอร์การ์ดจริง ----------

function drawLandscape({ round, grid, games = [], stats = null }, { photo = null, crop = {} } = {}) {
  let photoRect = null;
  const ps = grid.players;
  const n = ps.length;
  const solo = n === 1;
  const rows = grid.rows;
  const half = grid.half ?? 9;
  const front = rows.filter((r) => r.number <= half);
  const back = rows.filter((r) => r.number > half);
  const split = front.length > 0 && back.length > 0;
  const hasHc = rows.some((r) => Number.isInteger(r.hc));
  const dist = (r) => (Number(r.hole?.distance) > 0 ? Number(r.hole.distance) : null);
  const hasDist = rows.some(dist);
  const unit = rows.find(dist)?.hole.distance_unit === 'm' ? 'เมตร' : 'หลา';
  const sumDist = (rs) => (rs.length && rs.every(dist) ? rs.reduce((a, r) => a + dist(r), 0) : '');

  // ความกว้างเนื้อหาคงที่ 1600 แล้วขยายคอลัมน์หลุมให้เต็ม
  const W0 = 1600, PAD = 32, CW = W0 - PAD * 2;
  const fixed = 200 + (split ? 68 * 2 : 0) + 80 + 76;
  const holeW = Math.min(110, (CW - fixed) / rows.length);
  const cols = [{ type: 'label', w: 200 + Math.max(0, CW - fixed - holeW * rows.length) }];
  const addHoles = (rs) => rs.forEach((r) => cols.push({ type: 'hole', w: holeW, r }));
  if (split) {
    addHoles(front);
    cols.push({ type: 'sum', w: 68, label: 'OUT', part: grid.front, rs: front });
    addHoles(back);
    cols.push({ type: 'sum', w: 68, label: 'IN', part: grid.back, rs: back });
  } else {
    addHoles(rows);
  }
  cols.push({ type: 'tot', w: 80, label: 'รวม', part: grid.total, rs: rows });
  cols.push({ type: 'diff', w: 76, label: '+/−' });
  let cx = PAD;
  for (const c of cols) { c.x = cx; c.mid = cx + c.w / 2; cx += c.w; }
  const TW = CW;

  const HEADER_H = 124, HEAD_H = 44, DIST_H = 30, PAR_H = 38, HC_H = 30, FOOT_H = 40;
  let P_H = n <= 2 ? 66 : n <= 4 ? 56 : 48;
  const tableY = HEADER_H + 22;
  const fixedRows = HEAD_H + (hasDist ? DIST_H : 0) + PAR_H + (hasHc ? HC_H : 0);

  // ---- จัดแผงล่าง: ซ้ายเป็นสรุปแบบกะทัดรัด ขวาเป็นรูปก๊วน (ไม่มีรูปใช้เกม/ไฮไลต์/อันดับ) ----
  const m = measurer();
  const kinds = kindsIn(grid);
  const tiles = solo ? highlightTiles(grid, stats) : [];
  const counts = kinds.length ? (solo
    ? { minH: (w) => 52 + Math.ceil(kinds.length / Math.min(4, kinds.length)) * 86 + 12, draw: (x, y, w, h) => drawTiles(p, 'สรุปสกอร์', countTiles(grid, kinds), x, y, w, h) }
    : { minH: () => 108 + n * 32 + 8, draw: (x, y, w, h) => drawCounts(p, grid, kinds, x, y, w, h) }) : null;
  const gamesPanel = (w) => (games.length ? { minH: () => layoutGames(m, games, w).h, draw: (x, y, ww, h) => drawGames(p, layoutGames(p, games, ww), x, y, ww, h) } : null);
  const tilesPanel = (maxCols) => (tiles.length ? { tiles: true, minH: (w) => 52 + Math.ceil(tiles.length / Math.min(maxCols, tiles.length)) * 86 + 12, draw: (x, y, w, h) => drawTiles(p, 'ไฮไลต์รอบนี้', tiles, x, y, w, h, maxCols) } : null);
  const leader = !solo ? { minH: () => 62 + n * 40, draw: (x, y, w, h) => drawLeader(p, grid, x, y, w, h) } : null;

  let left, right;
  if (photo) {
    left = [counts, gamesPanel(600), tilesPanel(4)].filter(Boolean);
    right = [{ minH: () => 300, draw: (x, y, w, h) => { drawPhoto(p, photo, x, y, w, h, 16, crop); photoRect = { x: x + ox, y, w, h }; } }];
  } else {
    left = [counts].filter(Boolean);
    right = [games.length ? gamesPanel(CW) : solo ? tilesPanel(4) : leader].filter(Boolean);
  }
  let LW = 0;
  if (left.length) {
    LW = solo ? 560 : Math.max(480, Math.min(640, 200 + kinds.length * 80));
    if (games.length && photo) LW = Math.max(LW, 620);
  }
  if (!right.length) LW = CW;
  const RW = CW - (LW && right.length ? LW + 20 : 0);
  const colH = (list, w) => list.reduce((a, x) => a + x.minH(w), 0) + 16 * Math.max(0, list.length - 1);
  let bottomNat = Math.max(colH(left, LW), colH(right, RW), 0);
  const natH = (ph) => tableY + fixedRows + n * ph + (bottomNat ? 20 + bottomNat : 0) + 20 + FOOT_H;
  // มีรูปแล้วแผงซ้ายยาวเกินกรอบ 16:9: เอาไฮไลต์ออกก่อน แล้วค่อยสรุปสกอร์ (ตารางมีเครื่องหมายอยู่แล้ว) เก็บผลเกมไว้
  for (const drop of [left.find((x) => x.tiles), counts]) {
    if (!photo || natH(P_H) <= W0 * 9 / 16 || left.length < 2 || !left.includes(drop)) continue;
    left = left.filter((x) => x !== drop);
    bottomNat = Math.max(colH(left, LW), colH(right, RW), 0);
  }

  // พื้นที่เหลือจาก 16:9 ให้แถวผู้เล่นก่อน แล้วที่เหลือยกให้แผงล่าง
  const maxP = n === 1 ? 96 : n === 2 ? 84 : n <= 4 ? 66 : 56;
  const spare = W0 * 9 / 16 - natH(P_H);
  if (spare > 0) P_H = Math.min(maxP, P_H + Math.floor(spare / n));
  const H = Math.max(W0 * 9 / 16, natH(P_H));
  const W = Math.max(W0, H * 16 / 9);
  const ox = (W - W0) / 2;
  const tableH = fixedRows + n * P_H;
  const bottomY = tableY + tableH + 20;
  const bottomH = H - 20 - FOOT_H - bottomY;

  const { canvas, p } = newCanvas(W, H);
  const { g } = p;
  p.fill(0, 0, W, H, C.page);
  headerBand(p, W, HEADER_H, { round, grid });
  g.save();
  g.translate(ox, 0);

  // ตาราง
  g.save();
  p.box(PAD, tableY, TW, tableH, 16, C.bg);
  g.clip();
  const band = (y, h, base, { sum = C.sumBg, tot = C.deep } = {}) => {
    p.fill(PAD, y, TW, h, base);
    for (const c of cols) {
      if (c.type === 'sum') p.fill(c.x, y, c.w, h, sum);
      if (c.type === 'tot') p.fill(c.x, y, c.w, h, tot);
    }
  };
  let y = tableY;
  band(y, HEAD_H, C.head, { sum: C.head, tot: '#0a2e1c' });
  for (const c of cols) {
    const my = y + HEAD_H / 2 + 1;
    if (c.type === 'label') p.text('หลุม', c.x + 18, my, { size: 15, weight: 700, color: '#ffffff', align: 'left' });
    else if (c.type === 'hole') p.text(c.r.number, c.mid, my, { size: 17, weight: 700, color: '#ffffff' });
    else p.text(c.label, c.mid, my, { size: 14, weight: 700, color: c.type === 'diff' ? 'rgba(255,255,255,0.8)' : '#ffffff' });
  }
  y += HEAD_H;

  if (hasDist) {
    band(y, DIST_H, C.bg);
    for (const c of cols) {
      const my = y + DIST_H / 2 + 1;
      if (c.type === 'label') p.text(`ระยะ (${unit})`, c.x + 18, my, { size: 13, color: C.muted, align: 'left' });
      else if (c.type === 'hole') p.text(dist(c.r) ?? '', c.mid, my, { size: 14, color: C.muted });
      else if (c.type === 'sum') p.text(sumDist(c.rs), c.mid, my, { size: 13, weight: 600, color: C.muted });
      else if (c.type === 'tot') p.text(sumDist(c.rs), c.mid, my, { size: 13, weight: 600, color: 'rgba(255,255,255,0.8)' });
    }
    p.line(PAD, y + DIST_H, PAD + TW, y + DIST_H);
    y += DIST_H;
  }

  band(y, PAR_H, C.brandSoft, { sum: '#d3e9da' });
  for (const c of cols) {
    const my = y + PAR_H / 2 + 1;
    if (c.type === 'label') p.text('พาร์', c.x + 18, my, { size: 15, weight: 700, color: C.brand, align: 'left' });
    else if (c.type === 'hole') p.text(c.r.par ?? '–', c.mid, my, { size: 17, weight: 700, color: C.brand });
    else if (c.type === 'sum') p.text(c.part.par || '', c.mid, my, { size: 17, weight: 700, color: C.brand });
    else if (c.type === 'tot') p.text(c.part.par || '', c.mid, my, { size: 18, weight: 700, color: '#ffffff' });
  }
  y += PAR_H;

  if (hasHc) {
    band(y, HC_H, C.bg);
    for (const c of cols) {
      const my = y + HC_H / 2 + 1;
      if (c.type === 'label') p.text('HC (ความยาก)', c.x + 18, my, { size: 13, color: C.muted, align: 'left' });
      else if (c.type === 'hole') p.text(c.r.hc ?? '', c.mid, my, { size: 14, color: C.muted });
    }
    p.line(PAD, y + HC_H, PAD + TW, y + HC_H, C.line);
    y += HC_H;
  }

  const big = P_H >= 72;
  ps.forEach((pl, i) => {
    band(y, P_H, i % 2 ? C.alt : C.bg);
    const my = y + P_H / 2;
    const hc = Number(pl.handicap) > 0 ? `HC ${pl.handicap}` : '';
    for (const c of cols) {
      if (c.type === 'label') {
        const ar = big ? 20 : n <= 2 ? 17 : 15;
        avatar(p, pl.name, i, c.x + 16 + ar, my, ar);
        const nx = c.x + 16 + ar * 2 + 10, maxW = c.x + c.w - nx - 10;
        p.text(pl.name, nx, hc ? my - 9 : my + 1, { size: big ? 20 : 17, weight: 700, align: 'left', maxW });
        if (hc) p.text(hc, nx, my + 14, { size: 12, color: C.muted, align: 'left' });
      } else if (c.type === 'hole') {
        scoreCell(p, c.r.cells[pl.id], c.mid, my, big ? 18 : 15, big ? 21 : 17);
      } else if (c.type === 'sum' || c.type === 'tot') {
        const b = c.part.byPlayer[pl.id];
        p.text(totalText(grid, b, pl.id, c.part), c.mid, my + 1, {
          size: c.type === 'tot' ? (big ? 26 : 21) : (big ? 20 : 17), weight: 700, color: c.type === 'tot' ? '#ffffff' : C.ink,
        });
      } else if (c.type === 'diff') {
        const over = grid.total.byPlayer[pl.id].over;
        if (over == null) { p.text('–', c.mid, my + 1, { color: C.faint }); continue; }
        const [bg, ink] = over < 0 ? [C.redSoft, C.red] : over === 0 ? ['#e4ecfb', C.blue] : [C.graySoft, C.ink];
        p.box(c.mid - 27, my - 15, 54, 30, 15, bg);
        p.text(fmtOver(over), c.mid, my + 1, { size: 16, weight: 700, color: ink });
      }
    }
    if (i < n - 1) p.line(PAD, y + P_H, PAD + TW, y + P_H);
    y += P_H;
  });

  const bodyY = tableY + HEAD_H;
  cols.forEach((c, i) => {
    if (!i) return;
    const strong = c.type !== 'hole' || cols[i - 1].type !== 'hole';
    p.line(c.x, bodyY, c.x, tableY + tableH, strong ? C.line : C.grid);
  });
  g.restore();
  p.box(PAD, tableY, TW, tableH, 16, null, C.line);

  // แผงล่าง: แผงสุดท้ายของแต่ละฝั่งยืดให้เต็มความสูง
  const stack = (list, x, w) => {
    let yy = bottomY;
    list.forEach((it, i) => {
      const h = i === list.length - 1 ? bottomY + bottomH - yy : it.minH(w);
      it.draw(x, yy, w, h);
      yy += h + 16;
    });
  };
  if (bottomNat) {
    stack(left, PAD, LW);
    stack(right, PAD + (left.length ? LW + 20 : 0), left.length ? RW : CW);
  }
  g.restore();
  footer(p, W, H - 22, PAD, openNote(grid));
  canvas.photoRect = photoRect && { ...photoRect, W, H };
  return canvas;
}

// ---------- แนวตั้ง: สัดส่วนจอมือถือ ----------
// เดิมเป็นแถบยาวแคบ (ก๊วน 1–2 คนได้รูปราว 1:3 เปิดในมือถือแล้วตัวเล็ก) ตอนนี้จัดให้ได้ 9:16 ใกล้เคียงที่สุด
// · ก๊วน 1–2 คนที่มีทั้งครึ่งแรกและครึ่งหลัง: ตาราง 2 ครึ่งวางคู่กัน + แถบยอดรวมเต็มความกว้าง
// · 3 คนขึ้นไป หรือรอบที่แบ่งครึ่งไม่ได้: ตารางเดียว หลุมเป็นแถว ผู้เล่นเป็นคอลัมน์
// พื้นที่ที่เหลือจาก 9:16 ขยายแถวตาราง (ตัวเลขใหญ่ขึ้น) แล้วรูปก๊วน แล้วแผงสรุป
// เนื้อหาเกินจอมือถือ (19.5:9): ตัดไฮไลต์ก่อน แล้วสรุปสกอร์ของคนเดียว (ตารางมีเครื่องหมายอยู่แล้ว) แล้วย่อแถว
// ยังเกินอีก (ก๊วนใหญ่ + หลายเกม) รูปยาวขึ้นตามเนื้อหา
export const PORTRAIT = { fit: 16 / 9, max: 19.5 / 9 };
const P_ROW = 38, P_ROW_MIN = 32, P_GAP = 16, P_HEADER = 120, P_FOOT = 40, P_PAD = 20, P_TGAP = 12;

// ความสูงแผงช่องตัวเลข: ช่องที่มีบรรทัดล่าง (เช่น "GIR") ต้องสูงกว่า ไม่งั้นตัวเลขทับหัวข้อ
const tilesH = (count, cols, tileH) => {
  const rows = Math.ceil(count / Math.min(cols, count));
  return 52 + 18 + rows * tileH + (rows - 1) * 10;
};

// วางผังรูปแนวตั้ง (ไม่ต้องใช้ canvas ทดสอบได้) · gamesH = ความสูงแผงเกม หรือฟังก์ชันรับความกว้าง
export function portraitPlan(grid, { stats = null, gamesH = 0, photo = false } = {}) {
  const ps = grid.players;
  const n = ps.length;
  const solo = n === 1;
  const half = grid.half ?? 9;
  const front = grid.rows.filter((r) => r.number <= half);
  const back = grid.rows.filter((r) => r.number > half && r.number <= half * 2);
  const split = n <= 2 && front.length > 0 && back.length > 0 && front.length + back.length === grid.rows.length;
  const hasHc = grid.rows.some((r) => Number.isInteger(r.hc));

  // คอลัมน์ยืดตามน้ำหนัก หลุม : พาร์ : HC : ผู้เล่น · ช่องผู้เล่นแคบสุด 64 (2 ตาราง) / 80 (ตารางเดียว)
  const PW = 1.7;
  const wt = [1, 1, ...(hasHc ? [0.85] : []), ...ps.map(() => PW)];
  const wtSum = wt.reduce((a, b) => a + b, 0);
  const tables = split ? 2 : 1;
  const W = Math.max(540, Math.ceil(((split ? 64 : 80) * wtSum / PW) * tables + P_TGAP * (tables - 1) + P_PAD * 2));
  const CW = W - P_PAD * 2;
  const TW = split ? (CW - P_TGAP) / 2 : CW;
  const colW = wt.map((w) => TW * w / wtSum);

  const sub = (label, part) => ({ type: 'sub', label, part });
  const [l1, l2] = halfLabels(half);
  const tablesLines = [];
  if (split) {
    const len = Math.max(front.length, back.length);
    const rowsOf = (rs) => [...rs.map((r) => ({ type: 'hole', r })), ...Array.from({ length: len - rs.length }, () => ({ type: 'hole', r: null }))];
    tablesLines.push([{ type: 'head' }, ...rowsOf(front), sub(l1, grid.front)], [{ type: 'head' }, ...rowsOf(back), sub(l2, grid.back)]);
  } else {
    const lines = [{ type: 'head' }];
    const after = grid.rows.some((x) => x.number > half);
    for (const r of grid.rows) {
      lines.push({ type: 'hole', r });
      if (r.number === half && after) lines.push(sub(l1, grid.front));
    }
    if (after && grid.rows.some((x) => x.number <= half)) lines.push(sub(l2, grid.back));
    lines.push({ type: 'total', label: 'รวม', part: grid.total });
    tablesLines.push(lines);
  }
  const nLines = tablesLines[0].length;
  const units = split ? nLines + 1.5 : nLines;
  const barH = (rh) => Math.round(rh * 1.5);
  const tableH = (rh) => (split ? nLines * rh + 10 + barH(rh) : nLines * rh);

  // แผงใต้ตาราง: ความสูงต่ำสุด–สูงสุด
  const kinds = kindsIn(grid);
  const statTiles = solo && stats ? highlightTiles(grid, stats, { halves: false, kinds: false }) : [];
  const gh = typeof gamesH === 'function' ? gamesH(CW) : gamesH;
  let panels = [];
  if (kinds.length) {
    panels.push(solo ? { key: 'counts', min: tilesH(kinds.length, 4, 70), max: tilesH(kinds.length, 4, 70) + 60 }
      : { key: 'counts', min: 108 + n * 32 + 8, max: 108 + n * 52 + 12 });
  }
  if (statTiles.length) panels.push({ key: 'stats', min: tilesH(statTiles.length, 4, 84), max: tilesH(statTiles.length, 4, 84) + 40, tiles: statTiles });
  if (gh) panels.push({ key: 'games', min: gh, max: gh });
  if (photo) panels.push({ key: 'photo', min: Math.round(CW * 0.6), max: CW });

  const natural = (rh) => P_HEADER + 18 + tableH(rh) + panels.reduce((a, x) => a + P_GAP + x.min, 0) + P_GAP + P_FOOT;
  const hFit = Math.round(W * PORTRAIT.fit), hMax = Math.round(W * PORTRAIT.max);
  if (natural(P_ROW) > hMax) panels = panels.filter((x) => x.key !== 'stats');
  if (solo && natural(P_ROW_MIN) > hMax) panels = panels.filter((x) => x.key !== 'counts');
  let rowH = P_ROW;
  if (natural(rowH) > hMax) rowH = Math.max(P_ROW_MIN, Math.floor(P_ROW - (natural(P_ROW) - hMax) / units));
  let spare = hFit - natural(rowH);
  if (spare > 0) rowH = Math.min(split ? 56 : 50, Math.floor(rowH + spare / units));
  spare = hFit - natural(rowH);
  // ที่เหลือให้รูปก๊วนก่อน แล้วแบ่งแผงอื่นเท่า ๆ กัน
  const hs = panels.map((x) => x.min);
  const give = (i, want) => { const add = Math.max(0, Math.min(want, panels[i].max - hs[i])); hs[i] += add; spare -= add; };
  panels.forEach((x, i) => { if (x.key === 'photo' && spare > 0) give(i, spare); });
  for (let pass = 0; pass < 3 && spare >= 1; pass++) {
    const open = panels.map((_, i) => i).filter((i) => hs[i] < panels[i].max);
    if (!open.length) break;
    const each = spare / open.length;
    open.forEach((i) => give(i, each));
  }
  const H = Math.max(hFit, Math.ceil(natural(rowH) + hs.reduce((a, h, i) => a + h - panels[i].min, 0)));
  return {
    split, solo, hasHc, W, H, CW, TW, colW, pStart: hasHc ? 3 : 2, rowH, barH: barH(rowH), tablesLines, kinds,
    panels: panels.map((x, i) => ({ ...x, h: hs[i] })),
  };
}

function drawPortrait({ round, grid, games = [], stats = null }, { photo = null, crop = {} } = {}) {
  const m = measurer();
  const plan = portraitPlan(grid, { stats, photo: !!photo, gamesH: games.length ? (w) => layoutGames(m, games, w).h : 0 });
  const { W, H, CW, TW, colW, pStart, rowH, split, solo, hasHc, tablesLines } = plan;
  const ps = grid.players;
  const n = ps.length;
  const k = Math.max(0.86, Math.min(1.32, rowH / P_ROW));
  const f = (size) => Math.round(size * k);
  const pw = colW[pStart];
  const markR = Math.min(rowH * 0.36, pw * 0.36);
  const stackTotals = pw < 96;   // ช่องแคบ: ยอดรวมกับ +/− ซ้อนกันแทนวางข้างกัน

  const { canvas, p } = newCanvas(W, H);
  const { g } = p;
  let photoRect = null;
  p.fill(0, 0, W, H, C.page);
  headerBand(p, W, P_HEADER, { round, grid }, { headline: false });

  const drawTable = (lines, x0, y0) => {
    const colX = [x0];
    for (let i = 1; i < colW.length; i++) colX[i] = colX[i - 1] + colW[i - 1];
    const cx = (i) => colX[i] + colW[i] / 2;
    const th = lines.length * rowH;
    g.save();
    p.box(x0, y0, TW, th, 14, C.bg);
    g.clip();
    let y = y0;
    lines.forEach((l, i) => {
      const my = y + rowH / 2 + 1;
      if (l.type === 'head') {
        p.fill(x0, y, TW, rowH, C.head);
        p.text('หลุม', cx(0), my, { size: f(13), weight: 700, color: '#ffffff', maxW: colW[0] - 4 });
        p.text('พาร์', cx(1), my, { size: f(13), weight: 700, color: '#ffffff', maxW: colW[1] - 4 });
        if (hasHc) p.text('HC', cx(2), my, { size: f(13), weight: 700, color: '#ffffff', maxW: colW[2] - 4 });
        ps.forEach((pl, j) => p.text(pl.name, cx(pStart + j), my, { size: f(15), weight: 700, color: '#ffffff', maxW: pw - 10 }));
      } else if (l.type === 'hole') {
        p.fill(x0, y, TW, rowH, i % 2 ? C.bg : C.alt);
        p.fill(colX[1], y, colW[1], rowH, C.brandSoft);
        const r = l.r;
        if (r) {
          p.text(r.number, cx(0), my, { size: f(16), weight: 700 });
          p.text(r.par ?? '–', cx(1), my, { size: f(16), weight: 700, color: C.brand });
          if (hasHc) p.text(r.hc ?? '', cx(2), my, { size: f(13), color: C.muted });
          ps.forEach((pl, j) => scoreCell(p, r.cells[pl.id], cx(pStart + j), y + rowH / 2, markR, f(17)));
        }
        p.line(x0, y + rowH, x0 + TW, y + rowH);
      } else {
        const dark = l.type === 'total';
        const ink = dark ? '#ffffff' : C.ink, ovInk = dark ? '#9fe0b8' : C.brand;
        p.fill(x0, y, TW, rowH, dark ? C.deep : C.sumBg);
        p.text(l.label, cx(0), my, { size: f(13), weight: 700, color: ink, maxW: colW[0] - 4 });
        p.text(l.part.par || '', cx(1), my, { size: f(15), weight: 700, color: dark ? '#ffffff' : C.brand });
        ps.forEach((pl, j) => {
          const b = l.part.byPlayer[pl.id];
          const x = cx(pStart + j);
          const t = totalText(grid, b, pl.id, l.part);
          const ov = b.over != null ? fmtOver(b.over) : '';
          if (stackTotals && ov) {
            p.text(t, x, my - rowH * 0.15, { size: f(dark ? 17 : 15), weight: 700, color: ink });
            p.text(ov, x, my + rowH * 0.26, { size: f(11), weight: 700, color: ovInk });
          } else {
            p.text(t, ov ? x - pw * 0.13 : x, my, { size: f(dark ? 18 : 16), weight: 700, color: ink });
            if (ov) p.text(ov, x + pw * 0.22, my, { size: f(13), weight: 700, color: ovInk });
          }
        });
        p.line(x0, y + rowH, x0 + TW, y + rowH, C.line);
      }
      y += rowH;
    });
    for (let i = 1; i < colW.length; i++) p.line(colX[i], y0 + rowH, colX[i], y0 + th, i >= pStart ? C.line : C.grid);
    g.restore();
    p.box(x0, y0, TW, th, 14, null, C.line);
  };

  // แถบยอดรวมใต้ตาราง 2 ครึ่ง: ชื่อ (ก๊วน 2 คน) + สกอร์รวม + เกิน/ต่ำกว่าพาร์
  const drawTotalBar = (x0, y0, w, h) => {
    p.box(x0, y0, w, h, 14, C.deep);
    const my = y0 + h / 2 + 1;
    const info = [`${grid.rows.length} หลุม`, grid.total.par ? `พาร์ ${grid.total.par}` : ''].filter(Boolean).join(' · ');
    p.text('รวม', x0 + 18, my - h * 0.14, { size: f(19), weight: 700, color: '#ffffff', align: 'left' });
    p.text(info, x0 + 18, my + h * 0.22, { size: f(12), color: 'rgba(255,255,255,0.75)', align: 'left', maxW: 140 });
    const areaX = x0 + 160, slot = (w - 160 - 12) / n;
    ps.forEach((pl, j) => {
      const sx = areaX + slot * j + slot / 2;
      const b = grid.total.byPlayer[pl.id];
      const t = String(totalText(grid, b, pl.id, grid.total));
      const ov = b.over != null ? fmtOver(b.over) : '';
      const ty = n > 1 ? my + h * 0.12 : my;
      if (n > 1) p.text(pl.name, sx, my - h * 0.25, { size: f(12), weight: 600, color: 'rgba(255,255,255,0.75)', maxW: slot - 12 });
      const big = f(n > 1 ? 24 : 30), small = f(n > 1 ? 14 : 17);
      const tw = p.width(t, big, 700), ow = ov ? p.width(ov, small, 700) + 8 : 0;
      const left = sx - (tw + ow) / 2;
      p.text(t, left, ty, { size: big, weight: 700, color: '#ffffff', align: 'left' });
      if (ov) p.text(ov, left + tw + 8, ty + big * 0.08, { size: small, weight: 700, color: '#9fe0b8', align: 'left' });
    });
  };

  let y = P_HEADER + 18;
  if (split) {
    drawTable(tablesLines[0], P_PAD, y);
    drawTable(tablesLines[1], P_PAD + TW + P_TGAP, y);
    y += tablesLines[0].length * rowH + 10;
    drawTotalBar(P_PAD, y, CW, plan.barH);
    y += plan.barH;
  } else {
    drawTable(tablesLines[0], P_PAD, y);
    y += tablesLines[0].length * rowH;
  }
  for (const pn of plan.panels) {
    y += P_GAP;
    switch (pn.key) {
      case 'counts':
        if (solo) drawTiles(p, 'สรุปสกอร์', countTiles(grid, plan.kinds), P_PAD, y, CW, pn.h, 4);
        else drawCounts(p, grid, plan.kinds, P_PAD, y, CW, pn.h);
        break;
      case 'stats': drawTiles(p, 'ไฮไลต์รอบนี้', pn.tiles, P_PAD, y, CW, pn.h, 4); break;
      case 'games': drawGames(p, layoutGames(p, games, CW), P_PAD, y, CW, pn.h); break;
      case 'photo':
        drawPhoto(p, photo, P_PAD, y, CW, pn.h, 14, crop);
        photoRect = { x: P_PAD, y, w: CW, h: pn.h };
        break;
    }
    y += pn.h;
  }
  footer(p, W, H - 22, P_PAD, openNote(grid));
  canvas.photoRect = photoRect && { ...photoRect, W, H };
  return canvas;
}

// ---------- ส่งออก ----------

export function drawScorecard(data, layout = 'landscape', opts = {}) {
  return layout === 'portrait' ? drawPortrait(data, opts) : drawLandscape(data, opts);
}

async function fontsReady() {
  try {
    await Promise.all([400, 600, 700].map((w) => document.fonts?.load(`${w} 16px "IBM Plex Sans Thai"`, 'กข 0123')));
    await document.fonts?.ready;
  } catch { /* ใช้ฟอนต์สำรองของเครื่อง */ }
}

// มีรูปก๊วนใช้ JPEG ให้ไฟล์เล็กพอส่งในแชต ไม่มีรูปใช้ PNG ให้ตัวหนังสือคม
export async function renderScorecard(data, layout, opts = {}) {
  await fontsReady();
  const canvas = drawScorecard(data, layout, opts);
  const type = opts.photo ? 'image/jpeg' : 'image/png';
  const blob = await new Promise((r) => canvas.toBlob(r, type, 0.9));
  // photoRect: ขนาดกรอบรูปก๊วนในรูปนี้ (หน้าปรับตำแหน่งใช้สัดส่วนเดียวกัน)
  return { blob, type, width: canvas.width, height: canvas.height, photoRect: canvas.photoRect ?? null };
}

export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// แชร์ไฟล์ผ่านเมนูของเครื่อง ถ้าเครื่องไม่รองรับจะบันทึกเป็นไฟล์แทน
export async function shareBlob(blob, name, title) {
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled';
    }
  }
  saveBlob(blob, name);
  return 'downloaded';
}
