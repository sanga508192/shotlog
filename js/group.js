// สกอร์ก๊วนและเกมในก๊วน (คำนวณล้วน ๆ ทดสอบด้วย node:test ได้)
// แต้มในเกมเป็นแต้มได้/เสียรวมกันเป็นศูนย์ ไม่ใช่จำนวนเงิน
import { holeScore } from './logic.js';

export const ME = 'me';
export const MAX_PLAYERS = 6;

export const SCORE_KINDS = [
  { v: 'mess', th: 'เละ' },
  { v: 'double', th: 'ดับเบิ้ล' },
  { v: 'bogey', th: 'โบกี้' },
  { v: 'par', th: 'พาร์' },
  { v: 'birdie', th: 'เบอร์ดี้' },
  { v: 'eagle', th: 'อีเกิ้ล' },
  { v: 'albatross', th: 'อัลบาทรอส' },
  { v: 'hio', th: 'โฮลอินวัน' },
];

export const GAME_TYPES = [
  { v: 'skin', th: 'Skin', desc: 'หลุมไหนมีคนตีน้อยที่สุดคนเดียว ได้ 1 สกิน (เสมอ = ทบไปหลุมถัดไปได้)' },
  { v: 'match', th: 'Matchplay ทุกคู่', desc: 'แข่งรายหลุมทุกคู่ในก๊วน ชนะหลุมได้ 1 แต้มจากคู่นั้น' },
  { v: 'team', th: 'ทีม 2 ต่อ 2', desc: 'เทียบสกอร์ดีที่สุดของแต่ละทีมรายหลุม (เลือกนับผลรวมทีมเพิ่มได้)' },
  { v: 'stableford', th: 'Stableford', desc: 'แต้มตามสกอร์เทียบพาร์: พาร์ 2 เบอร์ดี้ 3 โบกี้ 1 ดับเบิ้ลขึ้นไป 0' },
  { v: 'stroke', th: 'สโตรกรวม', desc: 'จัดอันดับสกอร์รวม ทั้งแบบไม่หักและหักแต้มต่อ' },
];

// ข้อมูลผู้เล่นที่เสีย (ไม่ใช่รายการ หรือไม่มีรหัส) ถือว่าเล่นคนเดียว ไม่ทำให้หน้าพัง
export function playersOf(round, myName = 'ฉัน') {
  const list = Array.isArray(round?.players) ? round.players.filter((p) => p && p.id != null) : [];
  return list.length ? list.map((p) => ({ ...p, name: String(p.name ?? '') })) : [{ id: ME, name: myName, handicap: null }];
}

export function playerName(round, pid, myName) {
  return playersOf(round, myName).find((p) => p.id === pid)?.name ?? '?';
}

// สกอร์ของผู้เล่นในหลุม: ตัวเราที่จดรายช็อตใช้ผลจากช็อต (นับเมื่อจบหลุม) นอกนั้นใช้เลขที่กรอก
export function playerHoleScore(hole, pid, shots = [], penalties = []) {
  if (pid === ME && (shots.length || penalties.length)) {
    const s = holeScore(hole, shots, penalties);
    return { strokes: s.total, final: hole.status === 'done', source: 'shots' };
  }
  const v = hole.group_scores?.[pid];
  return Number.isInteger(v) && v > 0 ? { strokes: v, final: true, source: 'quick' } : null;
}

// ปุ่มสกอร์ด่วน: ปุ่มใหญ่ 5 ค่า (เบอร์ดี้ถึง +3 · ไม่รู้พาร์ = 3–7) ปุ่มเล็กสำหรับค่าที่เจอน้อย
export function scorePadValues(par) {
  const base = Number.isInteger(par) && par >= 3 && par <= 6 ? par : 4;
  const big = Array.from({ length: 5 }, (_, i) => base - 1 + i);
  const small = [];
  for (let v = Math.max(1, base - 3); v <= base - 2; v++) small.push(v);
  small.push(base + 4, base + 5);
  return { big, small };
}

// ---------- พิมพ์สกอร์ทั้งรอบ ----------
// "5 4 5 6 3" · "5,4,5" · "545634654" (ติดกันได้ถ้าทุกหลุมต่ำกว่า 10) · "545 634 654" (เป็นชุด) · เลขไทย ๕๔๕
// "-" หรือ "x" = ข้ามหลุมนั้น (คงค่าเดิม) · สกอร์ 10 ขึ้นไปต้องเว้นวรรคแยก
export function parseScoreString(text) {
  const s = String(text ?? '').replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50)).trim();
  if (!s) return { values: [], error: null };
  const values = [];
  for (const chunk of s.split(/[\s,;/.|]+/).filter(Boolean)) {
    if (/^[-x_]+$/i.test(chunk)) { for (let i = 0; i < chunk.length; i++) values.push(null); continue; }
    if (!/^\d+$/.test(chunk)) return { values, error: `อ่าน "${chunk}" ไม่ได้ ใช้ได้แค่ตัวเลข เว้นวรรค และ - (ข้ามหลุม)` };
    const n = Number(chunk);
    // ชุดตัวเลขที่ค่าเกิน 20 = พิมพ์ติดกันหลายหลุม → แยกทีละหลัก
    const parts = chunk.length >= 3 || n > 20 ? [...chunk].map(Number) : [n];
    for (const v of parts) {
      if (v < 1) return { values, error: '0 ไม่ใช่สกอร์ · สกอร์ 10 ขึ้นไปให้เว้นวรรคแยกจากหลุมอื่น' };
      values.push(v);
    }
  }
  return { values, error: null };
}

// แผนการเติม: เริ่มที่หลุม start ทีละหลุมตามลำดับ · ของฉันในหลุมที่จดรายช็อตไว้ไม่ทับ (สกอร์มาจากช็อต)
// คืน { rows: [{ hole, value, old, skip }], error } · skip = 'typed' (พิมพ์ -) | 'shots'
export function planTypedScores({ holes, start = 1, values, pid, shotsOf = () => [], penaltiesOf = () => [] }) {
  const list = [...holes].sort((a, b) => a.number - b.number).filter((h) => h.number >= start);
  if (values.length > list.length) return { rows: [], error: `พิมพ์ ${values.length} หลุม แต่ตั้งแต่หลุม ${start} มีแค่ ${list.length} หลุม` };
  const rows = values.map((value, i) => {
    const hole = list[i];
    const shots = shotsOf(hole.id), pens = penaltiesOf(hole.id);
    const old = playerHoleScore(hole, pid, shots, pens);
    const skip = value == null ? 'typed' : pid === ME && (shots.length || pens.length) ? 'shots' : null;
    return { hole, value, old: old?.final ? old.strokes : null, skip };
  });
  return { rows, error: null };
}

// ทุกคนในรอบมีสกอร์สุดท้ายของหลุมนี้แล้วหรือยัง
export function holeAllScored(round, hole, shots = [], penalties = [], myName) {
  return playersOf(round, myName).every((p) => playerHoleScore(hole, p.id, shots, penalties)?.final);
}

export function classify(strokes, par) {
  if (!Number.isInteger(strokes) || !Number.isInteger(par)) return null;
  if (strokes === 1) return 'hio';
  const d = strokes - par;
  if (d <= -3) return 'albatross';
  if (d === -2) return 'eagle';
  if (d === -1) return 'birdie';
  if (d === 0) return 'par';
  if (d === 1) return 'bogey';
  if (d === 2) return 'double';
  return 'mess';
}

// ครึ่งรอบ: ปกติแบ่งที่หลุม 9 · สนามเล็กที่เล่นวน (เช่น 8 หลุม × 2) แบ่งที่รอบสนามแรก
export function halfOf(round, holeCount) {
  const s = round?.course_size;
  return Number.isInteger(s) && s >= 1 && s < holeCount ? s : 9;
}
export const halfLabels = (half) => (half === 9 ? ['9แรก', '9หลัง'] : ['รอบแรก', 'รอบหลัง']);

// ตาราง: แถวหลุม × คอลัมน์ผู้เล่น พร้อมรวม 9 แรก / 9 หลัง / ทั้งหมด และจำนวนแต่ละประเภท
// "เกิน" นับเฉพาะหลุมที่มีสกอร์ครบแล้วของคนนั้น
export function scoreGrid(round, holes, shotsOf = () => [], penaltiesOf = () => [], myName) {
  const players = playersOf(round, myName);
  const rows = holes.map((h) => {
    const cells = {};
    for (const p of players) {
      const sc = playerHoleScore(h, p.id, shotsOf(h.id), penaltiesOf(h.id));
      cells[p.id] = sc ? { ...sc, kind: sc.final ? classify(sc.strokes, h.par) : null } : null;
    }
    return { hole: h, number: h.number, par: h.par ?? null, hc: h.hc_index ?? null, cells };
  });
  const part = (filter) => {
    const out = { par: 0, byPlayer: {} };
    const rs = rows.filter(filter);
    out.par = rs.reduce((a, r) => a + (r.par || 0), 0);
    out.holes = rs.length;
    for (const p of players) {
      let strokes = 0, count = 0, over = 0, withPar = 0;
      for (const r of rs) {
        const c = r.cells[p.id];
        if (!c?.final) continue;
        strokes += c.strokes;
        count++;
        if (r.par) { over += c.strokes - r.par; withPar++; }
      }
      out.byPlayer[p.id] = { strokes, count, over: withPar ? over : null, unknownPar: count - withPar };
    }
    return out;
  };
  const counts = {};
  for (const p of players) {
    counts[p.id] = Object.fromEntries(SCORE_KINDS.map((k) => [k.v, 0]));
    for (const r of rows) {
      const k = r.cells[p.id]?.kind;
      if (k) counts[p.id][k]++;
    }
  }
  const half = halfOf(round, rows.length);
  return {
    players,
    rows,
    half,
    front: part((r) => r.number <= half),
    back: part((r) => r.number > half && r.number <= half * 2),
    total: part(() => true),
    counts,
  };
}

// หลุมที่ยังไม่นับในสกอร์รวมของผู้เล่น: pending = จดแล้วแต่ยังไม่จบหลุม (ตัวเลขจาง) · missing = ยังไม่มีสกอร์
// หลุมที่มีสกอร์ของใครสักคนใน ids (นับหลุมที่จดไว้แต่ยังไม่กดจบด้วย) · ใช้ซ่อนหลุมที่ไม่ได้เล่น เช่น จอง 18 หลุมแต่ตีได้ 9
export function playedHoleNums(grid, ids = grid.players.map((p) => p.id)) {
  return grid.rows.filter((r) => ids.some((id) => r.cells[id])).map((r) => r.number);
}

export function openHoles(grid, pid) {
  const pending = [], missing = [];
  for (const r of grid.rows) {
    const c = r.cells[pid];
    if (!c) missing.push(r.number);
    else if (!c.final) pending.push({ n: r.number, strokes: c.strokes });
  }
  return { pending, missing };
}

// 2,3,4,6 → "2–4, 6"
export function fmtRanges(nums) {
  const out = [];
  const s = [...nums].sort((a, b) => a - b);
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i ? `${s[i]}–${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.join(', ');
}

// ข้อความบอกว่าสกอร์รวมยังไม่ครบเพราะอะไร (ใช้ในรูปแชร์) · '' = ครบทุกคน
export function openNote(grid) {
  const parts = [];
  for (const pl of grid.players) {
    const { pending, missing } = openHoles(grid, pl.id);
    const bits = [];
    if (pending.length) bits.push(`หลุม ${fmtRanges(pending.map((x) => x.n))} ยังไม่จบ`);
    if (missing.length) bits.push(missing.length === grid.rows.length ? 'ยังไม่มีสกอร์' : `ไม่มีสกอร์หลุม ${fmtRanges(missing)}`);
    if (bits.length) parts.push(`${pl.name}: ${bits.join(' · ')}`);
  }
  return parts.length ? `* รวมเฉพาะหลุมที่จบแล้ว — ${parts.join(' · ')}` : '';
}

// อันดับ: เทียบกันเฉพาะคนที่มีสกอร์ครบเท่ากัน (จำนวนหลุมมากสุด) คนที่จดน้อยกว่าไม่ได้อันดับ
export function standings(grid) {
  const t = grid.total.byPlayer;
  const list = grid.players.map((pl, i) => ({ pl, i, b: t[pl.id] })).filter((x) => x.b.count);
  const full = Math.max(0, ...list.map((x) => x.b.count));
  const ranked = list.filter((x) => x.b.count === full).sort((a, b) => a.b.strokes - b.b.strokes);
  let rank = 0;
  ranked.forEach((x, k) => {
    if (k === 0 || x.b.strokes !== ranked[k - 1].b.strokes) rank = k + 1;
    x.rank = rank;
  });
  const rest = list.filter((x) => x.b.count < full).sort((a, b) => b.b.count - a.b.count || a.b.strokes - b.b.strokes)
    .map((x) => ({ ...x, rank: null }));
  return [...ranked, ...rest];
}

// ---------- แต้มต่อ ----------

// จำนวนสโตรกที่ได้รับในหลุมที่มีดัชนีความยาก si (1 = ยากสุด) จากแต้มต่อ allowance
export function strokesReceived(allowance, si, holeCount = 18) {
  if (!allowance || allowance <= 0 || !Number.isInteger(si) || si < 1) return 0;
  return Math.floor(allowance / holeCount) + (si <= allowance % holeCount ? 1 : 0);
}

const hcpOf = (players, pid) => Math.max(0, Math.round(Number(players.find((p) => p.id === pid)?.handicap) || 0));

// แต้มต่อของผู้เล่นเป็นของ 18 หลุม: รอบที่สั้นกว่า (9 หลุม หรือสนามเล็ก 8 หลุม × 2 = 16) ให้ตามสัดส่วนจำนวนหลุมของรอบ
// เช่น แต้มต่อ 18 เล่น 9 หลุม = 9 สโตรก (ตามหลัก WHS ครึ่งหนึ่งสำหรับ 9 หลุม)
export const prorate = (allowance, holeCount) => (holeCount > 0 && holeCount !== 18 ? Math.round((allowance * holeCount) / 18) : allowance);

// ลำดับความยากของหลุมในรอบนี้ (1 = ยากสุด) จาก HC ของสนาม
// เล่น 9 หลุมของสนาม 18 หลุม (HC 1–18 ปน) หรือสนามเล็กเล่นวน (HC ซ้ำ 2 ครั้ง) ก็แจกสโตรกตามความยากได้ถูก
// HC เท่ากัน: หลุมที่มาก่อนได้ก่อน (เล่นวน = แจกสลับรอบแรก/รอบหลัง) · หลุมที่ไม่มี HC ไม่ได้สโตรก
export function strokeIndexes(rows) {
  const list = rows.filter((r) => Number.isInteger(r.hc) && r.hc >= 1).sort((a, b) => a.hc - b.hc || a.number - b.number);
  return new Map(list.map((r, i) => [r.number, i + 1]));
}

// ---------- เกม ----------

function gameContext(game, grid) {
  const all = grid.players.map((p) => p.id);
  const ids = (game.players?.length ? game.players : all).filter((id) => all.includes(id));
  const point = Number(game.point) > 0 ? Number(game.point) : 1;
  const useHc = game.use_handicap !== false;
  const warnings = [];
  // หลุมที่นับได้ = ผู้เล่นในเกมมีสกอร์ครบทุกคน
  const holes = grid.rows.filter((r) => ids.every((id) => r.cells[id]?.final));
  if (useHc && ids.some((id) => hcpOf(grid.players, id) > 0) && holes.some((r) => !Number.isInteger(r.hc))) {
    warnings.push('บางหลุมยังไม่ได้กรอก HC (ดัชนีความยาก) จึงไม่ได้ให้แต้มต่อในหลุมนั้น');
  }
  return { ids, point, useHc, holes, warnings, ...strokePlan(grid) };
}

// รอบนี้มีกี่หลุม (ทั้งรอบ ไม่ใช่เฉพาะที่เล่นแล้ว) และลำดับความยากของแต่ละหลุม
function strokePlan(grid) {
  const n = grid.rows.length;
  const si = strokeIndexes(grid.rows);
  return { n, si, scale: (allowance) => prorate(allowance, n), got: (row, allowance) => strokesReceived(allowance, si.get(row.number), n) };
}

const net = (plan, row, pid, allowance) => row.cells[pid].strokes - plan.got(row, allowance);

// คนแฮนดิแคปต่ำสุดเล่นที่ 0 คนอื่นได้ส่วนต่าง (ตามสัดส่วนจำนวนหลุมของรอบ)
function relativeAllowances(ids, players, useHc, plan) {
  if (!useHc) return Object.fromEntries(ids.map((id) => [id, 0]));
  const min = Math.min(...ids.map((id) => hcpOf(players, id)));
  return Object.fromEntries(ids.map((id) => [id, plan.scale(hcpOf(players, id) - min)]));
}

function zeroPoints(ids) {
  return Object.fromEntries(ids.map((id) => [id, 0]));
}

export function skinGame(game, grid) {
  const ctx = gameContext(game, grid);
  const { ids, point, useHc, holes, warnings } = ctx;
  const allow = relativeAllowances(ids, grid.players, useHc, ctx);
  const points = zeroPoints(ids);
  const skins = zeroPoints(ids);
  const log = [];
  let carried = 0;
  for (const r of holes) {
    const nets = ids.map((id) => [id, net(ctx, r, id, allow[id])]);
    const best = Math.min(...nets.map(([, n]) => n));
    const winners = nets.filter(([, n]) => n === best).map(([id]) => id);
    if (winners.length === 1) {
      const won = 1 + carried;
      const w = winners[0];
      skins[w] += won;
      for (const id of ids) points[id] += id === w ? won * point * (ids.length - 1) : -won * point;
      log.push({ number: r.number, winner: w, skins: won });
      carried = 0;
    } else {
      if (game.carry !== false) carried++;
      log.push({ number: r.number, winner: null, tied: winners, carried: game.carry !== false ? carried : 0 });
    }
  }
  return { ids, skins, points, log, carriedOver: carried, holesCounted: holes.length, warnings };
}

export function matchGame(game, grid) {
  const ctx = gameContext(game, grid);
  const { ids, point, useHc, holes, warnings } = ctx;
  const points = zeroPoints(ids);
  const pairs = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j];
      const diff = useHc ? hcpOf(grid.players, a) - hcpOf(grid.players, b) : 0;
      // คนที่แฮนดิแคปสูงกว่าได้แต้มต่อเท่ากับส่วนต่าง (ตามสัดส่วนจำนวนหลุมของรอบ)
      const allowA = diff > 0 ? ctx.scale(diff) : 0;
      const allowB = diff < 0 ? ctx.scale(-diff) : 0;
      let wa = 0, wb = 0, halved = 0;
      const log = [];
      for (const r of holes) {
        const na = net(ctx, r, a, allowA), nb = net(ctx, r, b, allowB);
        const res = na < nb ? a : nb < na ? b : null;
        if (res === a) wa++; else if (res === b) wb++; else halved++;
        log.push({ number: r.number, winner: res });
      }
      points[a] += (wa - wb) * point;
      points[b] += (wb - wa) * point;
      pairs.push({ a, b, wonA: wa, wonB: wb, halved, strokesTo: allowA ? a : allowB ? b : null, strokes: Math.max(allowA, allowB), log });
    }
  }
  return { ids, points, pairs, holesCounted: holes.length, warnings };
}

export function teamGame(game, grid) {
  const ctx = gameContext(game, grid);
  const teams = (game.teams || []).map((t) => t.filter((id) => ctx.ids.includes(id)));
  if (teams.length !== 2 || teams.some((t) => !t.length)) {
    return { ids: ctx.ids, points: zeroPoints(ctx.ids), teams, log: [], holesCounted: 0, warnings: ['ยังจัดทีมไม่ครบ 2 ทีม'] };
  }
  const ids = teams.flat();
  const { point, useHc, warnings } = ctx;
  const holes = grid.rows.filter((r) => ids.every((id) => r.cells[id]?.final));
  const allow = relativeAllowances(ids, grid.players, useHc, ctx);
  const points = zeroPoints(ids);
  const won = [0, 0];
  const log = [];
  const award = (t, n) => {
    for (const id of teams[t]) points[id] += n * point;
    for (const id of teams[1 - t]) points[id] -= n * point;
  };
  for (const r of holes) {
    const nets = teams.map((t) => t.map((id) => net(ctx, r, id, allow[id])));
    const best = nets.map((n) => Math.min(...n));
    const entry = { number: r.number, best: null, total: null };
    if (best[0] !== best[1]) { const t = best[0] < best[1] ? 0 : 1; award(t, 1); won[t]++; entry.best = t; }
    if (game.team_total) {
      const sum = nets.map((n) => n.reduce((a, x) => a + x, 0));
      if (sum[0] !== sum[1]) { const t = sum[0] < sum[1] ? 0 : 1; award(t, 1); entry.total = t; }
    }
    log.push(entry);
  }
  return { ids, teams, points, won, log, holesCounted: holes.length, warnings };
}

export function stablefordGame(game, grid) {
  const ctx = gameContext(game, grid);
  const { ids, useHc, warnings } = ctx;
  const totals = zeroPoints(ids);
  const holesCounted = zeroPoints(ids);
  for (const r of grid.rows) {
    if (!Number.isInteger(r.par)) continue;
    for (const id of ids) {
      const c = r.cells[id];
      if (!c?.final) continue;
      const n = c.strokes - (useHc ? ctx.got(r, ctx.scale(hcpOf(grid.players, id))) : 0);
      totals[id] += Math.max(0, 2 + r.par - n);
      holesCounted[id]++;
    }
  }
  return { ids, totals, holesCounted, ranking: rank(ids, (id) => -totals[id]), warnings };
}

export function strokeGame(game, grid) {
  const ctx = gameContext(game, grid);
  const { ids, useHc, warnings } = ctx;
  const gross = zeroPoints(ids), netTotal = zeroPoints(ids), holesCounted = zeroPoints(ids);
  for (const r of grid.rows) {
    for (const id of ids) {
      const c = r.cells[id];
      if (!c?.final) continue;
      gross[id] += c.strokes;
      netTotal[id] += c.strokes - (useHc ? ctx.got(r, ctx.scale(hcpOf(grid.players, id))) : 0);
      holesCounted[id]++;
    }
  }
  return { ids, gross, net: netTotal, holesCounted, ranking: rank(ids, (id) => netTotal[id]), warnings };
}

// อันดับ: ค่าน้อยดีกว่า เท่ากันได้อันดับเท่ากัน
function rank(ids, score) {
  const sorted = [...ids].sort((a, b) => score(a) - score(b));
  let r = 0;
  return sorted.map((id, i) => {
    if (i === 0 || score(id) !== score(sorted[i - 1])) r = i + 1;
    return { id, rank: r };
  });
}

export function computeGame(game, grid) {
  switch (game.type) {
    case 'skin': return skinGame(game, grid);
    case 'match': return matchGame(game, grid);
    case 'team': return teamGame(game, grid);
    case 'stableford': return stablefordGame(game, grid);
    case 'stroke': return strokeGame(game, grid);
    default: return { ids: [], warnings: [`ไม่รู้จักเกม ${game.type}`] };
  }
}

// รวมแต้มได้/เสียจากทุกเกมที่เป็นแต้มแลกกัน (Skin, Matchplay, ทีม)
export function pointsSummary(games, grid) {
  const total = Object.fromEntries(grid.players.map((p) => [p.id, 0]));
  for (const g of games) {
    if (!['skin', 'match', 'team'].includes(g.type)) continue;
    const r = computeGame(g, grid);
    for (const [id, v] of Object.entries(r.points || {})) total[id] = (total[id] || 0) + v;
  }
  return total;
}

export function fmtOver(n) {
  if (n == null) return '–';
  return n > 0 ? `+${n}` : String(n);
}
