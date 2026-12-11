// ทดสอบการจดรายช็อตแบบเร็ว: แถวไม้แถวเดียว · ทีออฟพาร์ 3 "บนกรีน" ก่อน · เดาไม้จากประวัติ · จดทั้งหลุมทีเดียว
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as st from '../js/state.js';
import { outcomeOptions, clubChoices, CLUB_ROW, quickPad, holeReviewHtml } from '../js/views/shotform.js';
import { guessClub, historyClub, followup, resetDraft } from '../js/views/shotdraft.js';
import { holeAllView } from '../js/views/holeall.js';

// toast ใช้ DOM: แทนด้วยกล่องเปล่าพอให้ทำงานได้
const box = { innerHTML: '', hidden: true };
globalThis.document ??= { getElementById: () => box };

const clubId = (label) => st.bagClubs().find((c) => c.label === label)?.id;

test('ทีออฟพาร์ 3 เรียง "บนกรีน" ก่อน · พาร์ 4 ยังเป็นแฟร์เวย์', () => {
  assert.equal(outcomeOptions('tee', 3)[0].v, 'green');
  assert.equal(outcomeOptions('tee', 4)[0].v, 'fairway');
  assert.equal(outcomeOptions('tee', null)[0].v, 'fairway');
  assert.equal(outcomeOptions('putt', 3)[0].v, 'holed');
  // ช็อตที่ 2 ของพาร์ 5 = วางตัว แฟร์เวย์ก่อน · ช็อตที่ 3 = เข้ากรีน
  assert.equal(outcomeOptions('approach', 5, 2)[0].v, 'fairway');
  assert.equal(outcomeOptions('approach', 5, 3)[0].v, 'green');
  assert.equal(outcomeOptions('approach', 4, 2)[0].v, 'green');
  // ปุ่มลงน้ำ/OB ยังอยู่ครบในพาร์ 3
  assert.ok(outcomeOptions('tee', 3).some((o) => o.v === 'water'));
});

test('แถวไม้: ไม้ที่เลือกกับไม้ข้าง ๆ + ไม้ที่ใช้บ่อย ไม่เกินแถวเดียว', () => {
  const bag = Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, label: `C${i}` }));
  const r = clubChoices(bag, 'c7', new Map([['c0', 9], ['c7', 3]]));
  assert.equal(r.list.length, CLUB_ROW);
  assert.equal(r.more, 14 - CLUB_ROW);
  for (const id of ['c7', 'c6', 'c8', 'c0']) assert.ok(r.list.some((c) => c.id === id), id);
  // เรียงตามกระเป๋า (ไม้ยาว → สั้น) ไม่ใช่ตามคะแนน
  assert.deepEqual(r.list.map((c) => c.id), bag.filter((c) => r.list.includes(c)).map((c) => c.id));
  // ไม่รู้อะไรเลย = แสดงทุกไม้ · ขอดูทุกไม้ = ทุกไม้ · กระเป๋าเล็ก = ทุกไม้
  assert.equal(clubChoices(bag, null, new Map()).list.length, 14);
  assert.equal(clubChoices(bag, 'c7', new Map(), true).list.length, 14);
  assert.equal(clubChoices(bag.slice(0, CLUB_ROW + 1), 'c3', new Map()).list.length, CLUB_ROW + 1);
});

async function seedHistory() {
  await st.load();
  const I7 = clubId('I7');
  const PW = clubId('PW');
  const ops = [];
  const addRound = (rid, course, date, holes) => {
    ops.push({ store: 'rounds', put: { id: rid, played_at: date, course_id: course, course_name_snapshot: course, status: 'complete', hole_count: 18, shot_logging: true } });
    for (const [n, par, clubs] of holes) {
      const hid = `${rid}-h${n}`;
      ops.push({ store: 'holes', put: { id: hid, round_id: rid, number: n, par, status: 'done' } });
      clubs.forEach(([cid, type], i) => ops.push({ store: 'shots', put: { id: `${hid}-s${i + 1}`, hole_id: hid, round_id: rid, sequence: i + 1, club_id: cid, shot_type: type, end_lie: 'green' } }));
    }
  };
  // สนาม A หลุม 5: ช็อตที่ 2 ใช้ 7i · สนาม B: ช็อตที่ 2 ของพาร์ 4 ใช้ PW สองครั้ง
  addRound('hA', 'courseA', '2026-11-01', [[5, 4, [[null, 'tee'], [I7, 'approach']]]]);
  addRound('hB', 'courseB', '2026-11-08', [[1, 4, [[null, 'tee'], [PW, 'approach']]], [2, 4, [[null, 'tee'], [PW, 'approach']]]]);
  await st.commit(ops);
  return { I7, PW };
}

test('เดาไม้จากประวัติ: หลุมเดียวกันก่อน แล้วค่อยช็อตลำดับเดียวกันของพาร์เดียวกัน ไม่ต้องใช้ GPS', async () => {
  const { I7, PW } = await seedHistory();
  const a = guessClub({ course_id: 'courseA' }, { number: 5, par: 4 }, 2, 'approach');
  assert.equal(a.club, I7);
  assert.match(a.why, /หลุมนี้/);
  const b = guessClub({ course_id: 'courseC' }, { number: 3, par: 4 }, 2, 'approach');
  assert.equal(b.club, PW);
  assert.match(b.why, /ช็อตที่ 2 ของพาร์ 4/);
  // พาร์อื่น: ไม้ที่ใช้บ่อยสุดกับช็อตประเภทนี้ต้องใช้มาแล้ว ≥ 3 ครั้ง (PW แค่ 2) จึงยังไม่เดา
  assert.equal(historyClub({ courseId: null, courseHole: 1, par: 5, seq: 3, type: 'approach' }), null);
  // พัตไม่เดาจากประวัติ (ใช้พัตเตอร์)
  assert.equal(historyClub({ seq: 4, type: 'putt' }), null);
  assert.equal(guessClub({}, { number: 1, par: 4 }, 4, 'putt').club, st.bagClubs().find((x) => x.category === 'putter')?.id);
});

test('คำถามหลังตี: ทุกช็อต = บรรทัดเดียว · ไม่ถาม = ไม่มีปุ่ม 👍 · ตอนจบหลุมมีรายการทบทวน', async () => {
  await st.load();
  const last = { id: 's1', sequence: 1, club_id: null, shot_type: 'tee', end_lie: 'rough', counted: true };
  resetDraft({ id: 'r', shot_logging: true }, { id: 'h', number: 1, par: 4, status: 'playing' });
  const each = quickPad(st.bagClubs(), [last], { mode: 'each' });
  assert.match(each, /qp-last/);
  assert.match(each, /data-act="qassess"/);
  assert.match(each, /data-act="qdir"/);
  const off = quickPad(st.bagClubs(), [last], { mode: 'off' });
  assert.doesNotMatch(off, /qassess|qdir/);
  assert.match(quickPad(st.bagClubs(), [last], { mode: 'off', gpsOn: true }), /data-act="qland"/);
  const rev = holeReviewHtml([last, { id: 's2', sequence: 2, shot_type: 'approach', end_lie: 'green', assessment: 'good' }]);
  assert.match(rev, /data-id="s1"/);
  assert.doesNotMatch(rev, /data-id="s2"/);
  assert.equal(followup(), 'each');
});

test('จดทั้งหลุมทีเดียว: ไม้ → ผล → ลงน้ำเพิ่มสโตรกปรับ → พัต → บันทึก = หลุมจบ สกอร์ถูก', async () => {
  await st.load();
  const rid = 'r-all';
  await st.commit([
    { store: 'rounds', put: { id: rid, played_at: '2026-12-11', course_name_snapshot: 'สนาม', status: 'playing', hole_count: 18, shot_logging: true, current_hole: 1 } },
    { store: 'holes', put: { id: `${rid}-h1`, round_id: rid, number: 1, par: 4, status: 'playing' } },
  ]);
  let v;
  const ctx = { rerender: () => { v = holeAllView([rid, '1'], ctx); }, go() {} };
  ctx.rerender();
  const D = clubId('D');
  const tap = (act, dataset = {}) => v.actions[act]({ dataset, disabled: false });
  tap('club', { v: D });
  tap('out', { v: 'water' });          // ทีออฟลงน้ำ → ดรอป +1
  assert.match(v.html, /\+1/);
  assert.match(v.html, /ช็อตที่ 2/);
  assert.match(v.html, /แนะนำ PW/);      // ช็อตที่ 2 ของพาร์ 4 เดาจากประวัติ
  tap('out', { v: 'green' });          // ช็อตที่ 2 (สโตรกที่ 3 หลังดรอป) ขึ้นกรีน
  assert.match(v.html, /พัตจนลงหลุม/);
  tap('putts', { n: '2' });
  assert.match(v.html, /จบหลุม สกอร์ 5/);
  await v.actions.save({ dataset: {}, disabled: false });
  const shots = st.shotsOf(`${rid}-h1`);
  assert.equal(shots.length, 4);
  assert.deepEqual(shots.map((s) => s.sequence), [1, 2, 3, 4]);
  assert.equal(shots[0].club_id, D);
  assert.equal(shots[0].end_lie, 'water');
  assert.equal(shots[1].start_lie, null);   // หลังดรอป ไม่รู้ว่าดรอปที่ไหน (เหมือนหน้าหลุม)
  assert.equal(shots.at(-1).holed, true);
  const pens = st.penaltiesOf(`${rid}-h1`);
  assert.equal(pens.length, 1);
  assert.equal(pens[0].related_shot_id_optional, shots[0].id);
  assert.equal(st.S.holes.get(`${rid}-h1`).status, 'done');
});
