// ทดสอบผังรูปสกอร์การ์ดแนวตั้ง: ต้องได้สัดส่วนจอมือถือ ไม่ใช่แถบยาวแคบ
// (ธ.ค. 2569 ผู้ใช้: จดสกอร์ 1–2 คน รูปแนวตั้งเล็กแต่ยาว · เดิมคนเดียว 18 หลุมได้ราว 380×1220 = 1:3.2)
import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreGrid } from '../js/group.js';
import { portraitPlan, PORTRAIT } from '../js/share.js';

const NAMES = ['บ.บิว', 'พี่รัน', 'โปรฐ', 'อ้วน', 'ป้าโหน่ง', 'อ้น'];
function gridOf(nPlayers, nHoles = 18, { hc = true, courseSize } = {}) {
  const players = NAMES.slice(0, nPlayers).map((name, i) => ({ id: i ? `p${i}` : 'me', name }));
  const round = { id: 'r', players, shot_logging: false, ...(courseSize ? { course_size: courseSize } : {}) };
  const holes = Array.from({ length: nHoles }, (_, i) => ({
    id: `h${i + 1}`, round_id: 'r', number: i + 1, par: [4, 4, 3, 5][i % 4], hc_index: hc ? ((i * 7) % 18) + 1 : null, status: 'done',
    group_scores: Object.fromEntries(players.map((p, k) => [p.id, [4, 5, 6, 3, 7][(i + k) % 5]])),
  }));
  return scoreGrid(round, holes, () => [], () => [], 'บ.บิว');
}
const ratio = (pl) => pl.H / pl.W;
const STATS = { holes: 18, putts: 34, gir: 4, fir: 6, firOf: 14, pen: 2 };

test('คนเดียว / 2 คน 18 หลุม: ตาราง 9 แรก | 9 หลัง วางคู่กัน ได้สัดส่วนระหว่าง 9:16 ถึง 9:19.5', () => {
  for (const [n, opts] of [[1, {}], [1, { stats: STATS }], [2, {}], [1, { photo: true }], [2, { photo: true }], [2, { gamesH: 150 }]]) {
    const pl = portraitPlan(gridOf(n), opts);
    assert.equal(pl.split, true, `${n} คน`);
    assert.equal(pl.tablesLines.length, 2);
    assert.equal(pl.tablesLines[0].length, 11, 'หัว + 9 หลุม + ยอดครึ่งรอบ');
    assert.ok(ratio(pl) >= PORTRAIT.fit - 0.01 && ratio(pl) <= PORTRAIT.max + 0.01, `${n} คน ${JSON.stringify(opts)}: ${pl.W}×${pl.H}`);
    assert.ok(pl.rowH >= 32, `แถวไม่เล็กเกินไป (${pl.rowH})`);
    assert.ok(pl.colW[pl.pStart] >= 64, 'ช่องสกอร์กว้างพอ');
  }
});

test('ที่ว่างเหลือ ขยายแถวให้ตัวเลขใหญ่ขึ้น · มีรูปก๊วนแล้วยาวเกินจอ ตัดไฮไลต์ก่อน', () => {
  const two = portraitPlan(gridOf(2));
  assert.ok(two.rowH > 38, `2 คนไม่มีแผงเสริม แถวขยาย (${two.rowH})`);
  const solo = portraitPlan(gridOf(1), { stats: STATS });
  assert.deepEqual(solo.panels.map((p) => p.key), ['counts', 'stats']);
  const withPhoto = portraitPlan(gridOf(1), { stats: STATS, photo: true });
  assert.ok(!withPhoto.panels.some((p) => p.key === 'stats'), 'มีรูปก๊วน: ตัดไฮไลต์');
  assert.ok(withPhoto.panels.some((p) => p.key === 'photo'), 'รูปก๊วนไม่ถูกตัด');
  assert.ok(ratio(withPhoto) <= PORTRAIT.max + 0.01);
});

test('3 คนขึ้นไป / 9 หลุม: ตารางเดียว · ก๊วน 6 คนกว้างขึ้นให้ชื่อไม่เบียด', () => {
  const three = portraitPlan(gridOf(3));
  assert.equal(three.split, false);
  assert.equal(three.tablesLines[0].length, 22, 'หัว + 18 หลุม + 2 ครึ่ง + รวม');
  assert.ok(ratio(three) <= PORTRAIT.max + 0.01, `${three.W}×${three.H}`);
  const six = portraitPlan(gridOf(6));
  assert.ok(six.colW[six.pStart] >= 80 && six.W > 540);
  const nine = portraitPlan(gridOf(1, 9));
  assert.equal(nine.split, false, 'มีครึ่งเดียว');
  assert.ok(ratio(nine) >= PORTRAIT.fit - 0.01);
  const noHc = portraitPlan(gridOf(1, 18, { hc: false }));
  assert.equal(noHc.pStart, 2, 'ไม่มี HC ไม่มีคอลัมน์ HC');
});

test('สนามสั้นเล่น 2 รอบ (8 หลุม × 2) แบ่งครึ่งตามขนาดสนาม · เล่นเกิน 2 รอบใช้ตารางเดียว', () => {
  const loop = portraitPlan(gridOf(1, 16, { courseSize: 8 }));
  assert.equal(loop.split, true);
  assert.equal(loop.tablesLines[0].length, 10);
  assert.equal(loop.tablesLines[0].at(-1).label, 'รอบแรก');
  const three = portraitPlan(gridOf(1, 24, { courseSize: 8 }));
  assert.equal(three.split, false);
});
