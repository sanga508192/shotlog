// จดทั้งหลุมทีเดียว: ใช้ตอนไม่ทันจดระหว่างเล่น (เช่น ตีกับก๊วนแล้วต้องรีบเดิน ไปจดที่แท่นทีถัดไป)
// แตะไม้ (แอปเดาไว้ให้จากประวัติ) → แตะว่าลูกไปจบที่ไหน → ช็อตถัดไป … → จำนวนพัต → บันทึกทีเดียว
// ลงน้ำ/OB/หาย/เล่นไม่ได้ เพิ่มสโตรกปรับให้เอง (ดรอป · OB/หาย = ตีใหม่จากจุดเดิม เปลี่ยนได้ที่ช็อตล่าสุด) แก้ทีหลังได้ในหน้าหลุม
import * as st from '../state.js';
import { esc, header, toast } from '../ui.js';
import { LIES, PENALTY_ENDS, RELIEFS, SHOT_TYPES, label } from '../constants.js';
import { suggestShotType, holeScore, fmtToPar } from '../logic.js';
import { blankShot, rehitAfter, guessClub, clubUsage, resetDraft } from './shotdraft.js';
import { outcomeOptions, outcomeButtons, clubRowHtml } from './shotform.js';
import { shotLogging } from './group.js';

// ร่างที่ยังไม่บันทึก (อยู่ข้ามการ render ของหลุมเดียวกัน)
const A = { key: null, rows: [], club: null, touched: false, all: false };
const DIR_ENDS = new Set(['rough', 'trees', 'bunker', 'water', 'ob', 'lost', 'unplayable']);

export function resetHoleAll() { Object.assign(A, { key: null, rows: [], club: null, touched: false, all: false }); }

export function holeAllView([roundId, numStr], ctx) {
  const round = st.S.rounds.get(roundId);
  const num = Number(numStr);
  const hole = round ? st.holesOf(roundId).find((h) => h.number === num) : null;
  if (!round || !hole) return { html: `${header('ไม่พบหลุม')}<div class="page"><p>ไม่พบหลุมนี้</p></div>` };
  const back = `#/round/${roundId}/hole/${num}`;
  const key = `${roundId}:${num}`;
  if (A.key !== key) { resetHoleAll(); A.key = key; }
  const par = Number.isInteger(hole.par) ? hole.par : null;
  const top = header('จดทั้งหลุม', { back, sub: `หลุม ${num}${par ? ` · พาร์ ${par}` : ''} · ${esc(round.course_name_snapshot)}` });
  if (!shotLogging(round) || hole.status !== 'playing') {
    return {
      html: `${top}<div class="page"><p class="card">${!shotLogging(round) ? 'รอบนี้จดแค่สกอร์ ไม่ได้จดรายช็อต' : 'หลุมนี้จบแล้ว ถ้าจะจดเพิ่ม กด "เปิดหลุมนี้อีกครั้ง" ในหน้าหลุมก่อน'}</p>
        <a class="btn block" href="${back}">กลับหน้าหลุม</a></div>`,
    };
  }

  const bag = st.bagClubs();
  const saved = st.shotsOf(hole.id);
  const pens = st.penaltiesOf(hole.id);
  const rowShots = A.rows.map((r) => r.shot);
  const all = [...saved, ...rowShots];
  const prev = all.at(-1) ?? null;
  const rehit = A.rows.length ? A.rows.at(-1).pen?.relief === 'rehit' : rehitAfter(hole.id, prev);
  const seq = all.length + 1;
  const holed = prev?.end_lie === 'holed';
  const draft = blankShot(round, hole, seq, prev, rehit);
  const guess = A.touched ? null : rehit && prev?.club_id ? { club: prev.club_id, why: 'ตีใหม่จากจุดเดิม ใช้ไม้เดิม' } : guessClub(round, hole, seq, draft.shot_type);
  const sel = A.touched ? A.club : (guess?.club && bag.some((c) => c.id === guess.club) ? guess.club : draft.club_id);
  const typeOf = (clubId) => suggestShotType({ seq, prev, clubCategory: st.club(clubId)?.category ?? null, rehit }) ?? draft.shot_type;
  const type = typeOf(sel);
  const onGreen = !!prev && !holed && (prev.shot_type === 'putt' || ['green', 'fringe'].includes(prev.end_lie));
  const sc = holeScore(hole, all, [...pens, ...A.rows.filter((r) => r.pen).map((r) => r.pen)]);
  const toPar = par && sc.total ? ` (${fmtToPar(sc.total - par)})` : '';
  const clubTh = (id) => st.club(id)?.label ?? '';

  const savedHtml = saved.length ? `<div class="ha-saved small muted">จดไว้แล้ว: ${saved.map((s) => `${s.sequence}. ${esc(clubTh(s.club_id))} → ${esc(label(LIES, s.end_lie) || '?')}`).join(' · ')}</div>` : '';
  const rowHtml = (r, i) => {
    const s = r.shot;
    const last = i === A.rows.length - 1;
    const pe = PENALTY_ENDS[s.end_lie];
    const relief = r.pen ? RELIEFS.find((x) => x.v === r.pen.relief) : null;
    const dirs = DIR_ENDS.has(s.end_lie) ? [['left', '←'], ['right', '→']].map(([v, th]) => `<button type="button" class="mini${s.direction === v ? ' on' : ''}" data-act="dir" data-i="${i}" data-v="${v}" aria-label="ไป${v === 'left' ? 'ซ้าย' : 'ขวา'}" aria-pressed="${s.direction === v}">${th}</button>`).join('') : '';
    const reliefBtn = relief && last && pe.reliefs.length > 1 ? `<button type="button" class="mini" data-act="relief" data-i="${i}" title="แตะเพื่อเปลี่ยนวิธีตีต่อ">${esc(relief.th)} +${relief.strokes} ↻</button>`
      : relief ? `<span class="small bad-txt">+${relief.strokes} ${esc(relief.th)}</span>` : '';
    return `<div class="ha-row"><b class="ha-n">${s.sequence}</b><span class="ha-t">${esc(clubTh(s.club_id))} → ${esc(label(LIES, s.end_lie))}</span><span class="qp-ask">${reliefBtn}${dirs}</span></div>`;
  };

  const html = `${top}
  <div class="page hole-all">
    <section class="card ha-shots">
      <div class="row between"><b>หลุม ${num}${par ? ` · พาร์ ${par}` : ''}</b><span class="small">${all.length ? `สกอร์ <b>${sc.total}</b>${toPar}` : ''}</span></div>
      ${savedHtml}
      ${A.rows.map(rowHtml).join('')}
      ${A.rows.length ? '<button type="button" class="linklike" data-act="undoRow">↶ ลบช็อตล่าสุด</button>'
    : '<p class="note">แตะไม้ แล้วแตะว่าลูกไปจบที่ไหน ทำต่อไปจนลงหลุม แล้วกดบันทึกทีเดียว · แอปเดาไม้ให้จากที่คุณเคยใช้</p>'}
    </section>
    ${holed ? '' : `<section class="card entry quick">
      <div class="row between qp-head"><h3>ช็อตที่ ${seq}</h3><span class="small muted">${esc(label(SHOT_TYPES, type))}</span></div>
      ${guess?.why && sel === guess.club ? `<p class="small muted qp-hint">แนะนำ ${esc(clubTh(sel))} · ${esc(guess.why)}</p>` : ''}
      ${onGreen ? `<div class="lbl">พัตจนลงหลุม</div><div class="putt-btns">${[1, 2, 3, 4].map((n) => `<button type="button" class="btn${n === 2 ? ' primary' : ''}" data-act="putts" data-n="${n}">${n} พัต</button>`).join('')}</div>
        <div class="lbl">หรือช็อตอื่น</div>` : ''}
      ${clubRowHtml(bag, sel, clubUsage(type), { all: A.all, act: 'club', moreAct: 'more' })}
      <div class="lbl">ลูกไปจบที่ไหน</div>
      ${outcomeButtons(outcomeOptions(type, par, seq), 'out')}
    </section>`}
    <button type="button" class="btn primary big block" data-act="save" ${A.rows.length ? '' : 'disabled'}>${!A.rows.length ? 'บันทึก'
    : holed ? `✓ บันทึก ${A.rows.length} ช็อต · จบหลุม สกอร์ ${sc.total}${toPar}` : `บันทึก ${A.rows.length} ช็อต (หลุมยังไม่จบ)`}</button>
    <a class="btn block" href="${back}">ยกเลิก กลับหน้าหลุม</a>
  </div>`;

  const push = (shot, pen = null) => A.rows.push({ shot, pen });
  const fresh = () => { A.club = null; A.touched = false; A.all = false; };

  return {
    html,
    actions: {
      club: (el) => { A.club = el.dataset.v; A.touched = true; A.all = false; ctx.rerender(); },
      more: () => { A.all = !A.all; ctx.rerender(); },
      out: (el) => {
        const v = el.dataset.v;
        const shot = { ...draft, club_id: sel, shot_type: type, end_lie: v, holed: v === 'holed' };
        const pe = PENALTY_ENDS[v];
        let pen = null;
        if (pe) {
          const r = RELIEFS.find((x) => x.v === pe.reliefs[0]);
          pen = { reason: pe.reason, strokes: r.strokes, relief: r.v };
          shot.assessment = 'needs_work';   // ลูกโทษคือช็อตที่ต้องปรับเสมอ (เหมือนหน้าหลุม)
        }
        push(shot, pen);
        fresh();
        ctx.rerender();
      },
      putts: (el) => {
        const n = Number(el.dataset.n);
        const putter = bag.find((c) => c.category === 'putter')?.id ?? null;
        let p = prev;
        for (let k = 0; k < n; k++) {
          const fin = k === n - 1;
          const s = { ...blankShot(round, hole, seq + k, p, false), club_id: putter, shot_type: 'putt', end_lie: fin ? 'holed' : 'green', holed: fin };
          push(s);
          p = s;
        }
        fresh();
        ctx.rerender();
      },
      dir: (el) => {
        const r = A.rows[Number(el.dataset.i)];
        if (!r) return;
        r.shot.direction = r.shot.direction === el.dataset.v ? null : el.dataset.v;
        ctx.rerender();
      },
      // วิธีตีต่อหลังลงน้ำ/OB (เฉพาะช็อตล่าสุด เพราะช็อตถัดไปเริ่มจากจุดที่ต่างกัน)
      relief: (el) => {
        const r = A.rows[Number(el.dataset.i)];
        const pe = r && PENALTY_ENDS[r.shot.end_lie];
        if (!pe || !r.pen) return;
        const next = pe.reliefs[(pe.reliefs.indexOf(r.pen.relief) + 1) % pe.reliefs.length];
        const rr = RELIEFS.find((x) => x.v === next);
        r.pen = { ...r.pen, relief: rr.v, strokes: rr.strokes };
        ctx.rerender();
      },
      undoRow: () => { A.rows.pop(); fresh(); ctx.rerender(); },
      save: async (el) => {
        if (el.disabled || !A.rows.length) return;
        el.disabled = true;
        const now = st.nowIso();
        const before = { ...st.S.holes.get(hole.id) };
        const ops = [];
        const shotIds = [], penIds = [];
        for (const r of A.rows) {
          const s = { ...r.shot, sequence: st.shotsOf(hole.id).length + shotIds.length + 1, created_at: now };
          shotIds.push(s.id);
          ops.push({ store: 'shots', put: s });
          if (r.pen) {
            const id = st.uid();
            penIds.push(id);
            ops.push({ store: 'penalties', put: { id, hole_id: hole.id, round_id: roundId, related_shot_id_optional: s.id, note: '', created_at: now, ...r.pen, auto: true } });
          }
        }
        const done = A.rows.at(-1).shot.holed;
        if (done) ops.push(st.patchOp('holes', hole.id, { status: 'done', finish: 'holed' }));
        if (!round.current_hole) ops.push(st.patchOp('rounds', roundId, { current_hole: num }));
        await st.commit(ops);
        const n = A.rows.length;
        const total = holeScore(st.S.holes.get(hole.id), st.shotsOf(hole.id), st.penaltiesOf(hole.id)).total;
        resetHoleAll();
        resetDraft(round, st.S.holes.get(hole.id));
        ctx.go(back);
        toast(`บันทึก ${n} ช็อต${done ? ` · หลุม ${num} สกอร์ ${total}` : ''}`, {
          label: 'เลิกทำ',
          run: async () => {
            await st.commit([...shotIds.map((id) => ({ store: 'shots', del: id })), ...penIds.map((id) => ({ store: 'penalties', del: id })), { store: 'holes', put: before }]);
            resetDraft(round, before);
            ctx.go(back);
          },
        });
      },
    },
  };
}
