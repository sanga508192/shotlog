// ทดสอบ "เฉพาะหลุมที่จด": จอง 18 หลุมแต่ตีได้ 9 → สกอร์การ์ดและรูปแสดงแค่หลุมที่จด ข้อมูลหลุมอื่นยังอยู่
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as st from '../js/state.js';
import { playedHoleNums } from '../js/group.js';
import { gridOf, trimGrid, unplayedInfo, scorecardData, openList, playedOnly, setPlayedOnly } from '../js/views/group.js';
import { scorecardView } from '../js/views/scorecard.js';
import { shareView } from '../js/views/share.js';
import { portraitPlan } from '../js/share.js';

const ctx = { rerender() {}, go() {} };

async function seed() {
  await st.load();
  const rid = 'r-nine';
  const ops = [{ store: 'rounds', put: { id: rid, played_at: '2026-12-10', course_name_snapshot: 'สนาม', status: 'complete', hole_count: 18, current_hole: 10,
    shot_logging: false, players: [{ id: 'me', name: 'บ.บิว' }, { id: 'p1', name: 'พี่รัน' }] } }];
  for (let n = 1; n <= 18; n++) {
    // ตีได้ 9 หลุมแรก · พี่รันตีหลุม 10 ต่ออีกหลุม
    const gs = n <= 9 ? { me: 5, p1: 4 } : n === 10 ? { p1: 6 } : {};
    ops.push({ store: 'holes', put: { id: `${rid}-h${n}`, round_id: rid, number: n, par: 4, status: n <= 10 ? 'done' : 'playing', group_scores: gs } });
  }
  await st.commit(ops);
  return rid;
}

test('หลุมที่จด / หลุมที่จะซ่อน ตามคนที่แสดง', async () => {
  const rid = await seed();
  const round = st.S.rounds.get(rid);
  const grid = gridOf(round);
  assert.deepEqual(playedHoleNums(grid), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(playedHoleNums(grid, ['me']), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const info = unplayedInfo(grid, ['me']);
  assert.equal(info.text, '10–18');
  assert.deepEqual([info.played, info.all], [9, 18]);
  assert.equal(unplayedInfo(gridOf({ ...round, id: 'none' })), null, 'ไม่มีหลุมที่จดเลย ไม่มีอะไรให้ซ่อน');

  const t = trimGrid(round, grid, ['me']);
  assert.equal(t.rows.length, 9);
  assert.deepEqual([t.total.par, t.total.byPlayer.me.strokes, t.total.byPlayer.me.count], [36, 45, 9]);
  assert.deepEqual(openList(round, t).filter((x) => x.p.id === 'me'), [], 'หลุมที่ซ่อนไม่ถูกเตือนว่าไม่มีสกอร์');
  assert.equal(st.holesOf(rid).length, 18, 'ข้อมูลหลุมยังอยู่ครบ');
});

test('รูปสกอร์การ์ด: เฉพาะหลุมที่จด ยอดรวมไม่มี * · รูปแนวตั้งเป็นตารางเดียว 9 หลุม', async () => {
  const round = st.S.rounds.get('r-nine');
  const full = scorecardData(round, { show: ['me'] });
  assert.equal(full.grid.rows.length, 18);
  const nine = scorecardData(round, { show: ['me'], playedOnly: true });
  assert.equal(nine.grid.rows.length, 9);
  assert.deepEqual(nine.grid.players.map((p) => p.id), ['me']);
  assert.equal(nine.grid.total.byPlayer.me.count, nine.grid.rows.length, 'ครบทุกหลุมที่แสดง = ไม่มี *');
  const both = scorecardData(round, { playedOnly: true });
  assert.equal(both.grid.rows.length, 10, 'แสดงทั้งก๊วน: เก็บหลุม 10 ที่พี่รันตี');
  const plan = portraitPlan(nine.grid);
  assert.equal(plan.split, false);
  assert.equal(plan.tablesLines[0].length, 11, 'หัว + 9 หลุม + รวม');
});

test('หน้าสกอร์การ์ดและหน้าแชร์: มีปุ่มเลือก ค่าเริ่มต้นเฉพาะหลุมที่จด กดทุกหลุมแล้วจำไว้', async () => {
  assert.equal(playedOnly(), true);
  let html = scorecardView(['r-nine'], ctx).html;
  assert.ok(html.includes('เฉพาะหลุมที่จด (10)') && html.includes('ทุกหลุม (18)'));
  assert.ok(!html.includes('data-n="15"'), 'ซ่อนแถวหลุม 15');
  assert.ok(shareView(['r-nine'], ctx).html.includes('หลุมในรูป'));
  await setPlayedOnly(false);
  html = scorecardView(['r-nine'], ctx).html;
  assert.ok(html.includes('data-n="15"'), 'แสดงทุกหลุม');
  await setPlayedOnly(true);
  // ระหว่างเล่น: สกอร์การ์ดในแอปแสดงครบ ไม่มีปุ่มเลือก
  await st.commit([st.patchOp('rounds', 'r-nine', { status: 'playing' })]);
  html = scorecardView(['r-nine'], ctx).html;
  assert.ok(!html.includes('เฉพาะหลุมที่จด') && html.includes('data-n="15"'));
});
