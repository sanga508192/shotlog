// ร่างช็อตของหน้าจดช็อต (อยู่ข้ามการ render): สถานะ การสร้างร่างใหม่ และไม้ที่ใช้บ่อย
import * as st from '../state.js';
import { PENALTY_ENDS, SHOT_TYPES, label } from '../constants.js';
import { suggestShotType } from '../logic.js';
import { courseHoleNo } from '../holemap.js';

// ---------- สถานะฟอร์มจดช็อต ----------
export const d = {
  F: null,   // ร่างช็อต
  mode: 'new',   // new | edit | insert
  typeTouched: false,
  details: false,
  saving: false,
  pen: null,   // ร่างสโตรกปรับ
  relief: null,   // ช็อตที่ลูกลงน้ำ/OB/หาย/เล่นไม่ได้: ตีต่อแบบไหน (RELIEFS)
  hint: '',   // เหตุผลของไม้ที่แนะนำ (แสดงอย่างเดียว ไม่บันทึก)
  suggestedFor: null,   // ร่างที่แนะนำไม้ไปแล้ว
  suggestedAt: null,   // ตำแหน่งตอนแนะนำ (เดินไปที่ลูกแล้ว → แนะนำใหม่ ถ้าผู้ใช้ยังไม่ได้เลือกเอง)
  clubTouched: false,   // ผู้ใช้เลือกไม้เอง → ไม่แนะนำทับ
  draftType: null,   // ประเภทช็อตที่ระบบเสนอตอนสร้างร่าง (ใช้คืนค่าเมื่อไม่มีไม้แนะนำ)
  puttDist: null,
  noteOpen: false,   // เปิดช่องหมายเหตุ (ปิดไว้ให้ฟอร์มสั้นลง)   // ระยะพัตแรกของปุ่มจบหลุมด้วยพัต
  allClubs: false,   // แถวไม้: แสดงทุกไม้ (ปกติแสดงเฉพาะไม้ที่น่าจะใช้ + ไม้อื่น)
};

// ถามต่อหลังตี (ดีไหม · ซ้าย/ขวา · ปักจุด): ทุกช็อต / รวมตอนจบหลุม / ไม่ถาม
export const FOLLOWUPS = [{ v: 'each', th: 'ทุกช็อต' }, { v: 'end', th: 'ตอนจบหลุม' }, { v: 'off', th: 'ไม่ถาม' }];
export const followup = () => { const v = st.setting('shot_followup', 'each'); return FOLLOWUPS.some((o) => o.v === v) ? v : 'each'; };

// ---------- ไม้ที่น่าจะใช้จากประวัติของคุณเอง ----------
// ใช้ช็อตจากรอบที่จดรายช็อต 20 รอบล่าสุด เฉพาะไม้ที่ยังอยู่ในกระเป๋า ไม่นับช็อตที่ไม่นับสกอร์และพัต
function eachPastShot(fn, limit = 20) {
  const inBag = new Set(st.bagClubs().map((c) => c.id));
  for (const r of st.rounds().filter((x) => x.shot_logging !== false).slice(0, limit)) {
    for (const h of st.holesOf(r.id)) {
      for (const s of st.shotsOf(h.id)) {
        if (s.club_id && inBag.has(s.club_id) && s.counted !== false && s.shot_type !== 'putt') fn(s, h, r);
      }
    }
  }
}
const topOf = (m) => [...m].sort((a, b) => b[1] - a[1])[0] ?? null;

// จำนวนครั้งที่ใช้แต่ละไม้กับช็อตประเภทนี้ (ใช้เลือกไม้ที่แสดงในแถวไม้)
export function clubUsage(type) {
  const m = new Map();
  if (!type) return m;
  eachPastShot((s) => { if (s.shot_type === type) m.set(s.club_id, (m.get(s.club_id) || 0) + 1); });
  return m;
}

// ไม้ที่น่าจะใช้ เรียงจากเจาะจงที่สุด: หลุมเดียวกันของสนามนี้ ช็อตลำดับเดียวกัน → ช็อตลำดับเดียวกันของพาร์เดียวกัน (≥ 2 ครั้ง)
// → ไม้ที่ใช้บ่อยกับช็อตประเภทนี้ (≥ 3 ครั้ง) · คืน { club, why } หรือ null
export function historyClub({ courseId = null, courseHole = null, par = null, seq, type }) {
  if (!type || type === 'putt' || !seq) return null;
  const sameHole = new Map(), sameSeq = new Map(), sameType = new Map();
  const add = (m, id) => m.set(id, (m.get(id) || 0) + 1);
  eachPastShot((s, h, r) => {
    if (courseId && r.course_id === courseId && courseHoleNo(h) === courseHole && s.sequence === seq) add(sameHole, s.club_id);
    if (Number.isInteger(par) && h.par === par && s.sequence === seq && s.shot_type === type) add(sameSeq, s.club_id);
    if (s.shot_type === type) add(sameType, s.club_id);
  });
  const a = topOf(sameHole);
  if (a) return { club: a[0], why: `หลุมนี้ครั้งก่อนใช้ไม้นี้${a[1] > 1 ? ` (${a[1]} ครั้ง)` : ''}` };
  const b = topOf(sameSeq);
  if (b && b[1] >= 2) return { club: b[0], why: seq === 1 ? `ทีออฟพาร์ ${par} ที่คุณใช้บ่อย` : `ช็อตที่ ${seq} ของพาร์ ${par} ที่คุณใช้บ่อย` };
  const c = topOf(sameType);
  if (c && c[1] >= 3) return { club: c[0], why: `ไม้ที่คุณใช้บ่อยตอน${label(SHOT_TYPES, type)}` };
  return null;
}

// ไม้ที่น่าจะใช้ของช็อตใหม่ โดยไม่ใช้ระยะ GPS: พัต = พัตเตอร์ · ทีออฟพาร์ 4–5 = ไม้ทีออฟที่ใช้บ่อย · อื่น ๆ = ประวัติ
export function guessClub(round, hole, seq, type) {
  if (type === 'putt') return { club: st.bagClubs().find((c) => c.category === 'putter')?.id ?? null, why: '' };
  if (seq === 1 && (hole.par ?? 0) >= 4) {
    const id = usualClub((s, h) => s.sequence === 1 && (h.par ?? 0) >= 4);
    if (id) return { club: id, why: 'ไม้ทีออฟที่คุณใช้บ่อย' };
  }
  return historyClub({ courseId: round.course_id ?? null, courseHole: courseHoleNo(hole), par: hole.par ?? null, seq, type });
}

// ไม้ที่ใช้บ่อยที่สุดในช็อตแบบนี้ (รอบที่จดรายช็อต 15 รอบล่าสุด) เฉพาะไม้ที่ยังอยู่ในกระเป๋า
export function usualClub(pick) {
  const inBag = new Set(st.bagClubs().map((c) => c.id));
  const count = new Map();
  for (const r of st.rounds().filter((x) => x.shot_logging !== false).slice(0, 15)) {
    for (const h of st.holesOf(r.id)) {
      for (const s of st.shotsOf(h.id)) {
        if (s.club_id && inBag.has(s.club_id) && pick(s, h)) count.set(s.club_id, (count.get(s.club_id) || 0) + 1);
      }
    }
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// วิธีตีต่อที่เก็บไว้กับสโตรกปรับอัตโนมัติของช็อตนั้น
export const reliefOf = (holeId, shotId) => st.penaltiesOf(holeId).find((p) => p.related_shot_id_optional === shotId && p.auto)?.relief ?? null;
export const rehitAfter = (holeId, prev) => !!prev && !!PENALTY_ENDS[prev.end_lie] && reliefOf(holeId, prev.id) === 'rehit';

// ช็อตถัดไปตีจากไหน: ตีใหม่จากจุดเดิม = จุดเริ่มเดิม · ดรอปหลังลงน้ำ/OB = ยังไม่รู้ (เลือกเองในรายละเอียด)
export function nextStart(prev, rehit) {
  if (!prev || prev.end_lie === 'holed') return null;
  if (PENALTY_ENDS[prev.end_lie]) return rehit ? prev.start_lie ?? null : null;
  return prev.end_lie ?? null;
}

// rehit: ช็อตก่อนหน้าตีใหม่จากจุดเดิมไหม (ปกติอ่านจากสโตรกปรับที่บันทึกแล้ว · หน้าจดทั้งหลุมส่งค่ามาเอง)
export function blankShot(round, hole, seq, prev, rehit = rehitAfter(hole.id, prev)) {
  const sug = suggestShotType({ seq, prev, clubCategory: null, rehit });
  return {
    id: st.uid(), round_id: round.id, hole_id: hole.id, sequence: seq,
    // พัต = พัตเตอร์ให้เลย (ไม่ต้องแตะเลือกไม้ทุกพัต)
    club_id: rehit ? prev.club_id ?? null : sug === 'putt' ? st.bagClubs().find((c) => c.category === 'putter')?.id ?? null : null,
    shot_type: sug, assessment: null,
    contact: null, direction: null, distance_result: null, target_result: null,
    start_lie: seq === 1 ? 'tee' : nextStart(prev, rehit),
    end_lie: null, distance_before: null, distance_after: null,
    distance_unit: round.distance_unit, measurement_method: null, raw_distance_text: '',
    target: null, target_text: '', note: '', holed: false, counted: true, not_counted_reason: '',
  };
}

export function resetDraft(round, hole, at = null) {
  const shots = st.shotsOf(hole.id);
  const seq = at ?? shots.length + 1;
  const prev = shots.filter((s) => s.sequence < seq).at(-1) ?? null;
  d.F = blankShot(round, hole, seq, prev);
  d.mode = at ? 'insert' : 'new';
  d.typeTouched = false;
  d.details = false;
  d.relief = null;
  d.hint = '';
  d.suggestedFor = null;
  d.suggestedAt = null;
  d.clubTouched = false;
  d.draftType = d.F.shot_type;
  d.puttDist = null;
  d.noteOpen = false;
  d.allClubs = false;
}
