// ทดสอบข้อความเมื่อต่อคลาวด์ไม่ได้: แยก "เครื่องไม่มีเน็ต" ออกจาก "เซิร์ฟเวอร์ไม่ตอบ"
// (3 ธ.ค. 2569: โปรเจกต์คลาวด์ถูกพัก เน็ตผู้ใช้ปกติ แต่แอปบอกให้ "ตรวจสอบสัญญาณ")
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { thaiError } from '../js/views/account.js';

const fails = [new TypeError('Failed to fetch'), new TypeError('Load failed'),
  new TypeError('NetworkError when attempting to fetch resource.'), new TypeError('fetch failed')];

test('เครื่องออนไลน์แต่ต่อเซิร์ฟเวอร์ไม่ได้ → บอกว่าเซิร์ฟเวอร์ไม่ตอบ ไม่โทษสัญญาณ', () => {
  for (const e of fails) {
    const t = thaiError(e, true);
    assert.match(t, /เซิร์ฟเวอร์คลาวด์/, e.message);
    assert.match(t, /ข้อมูลในเครื่องยังอยู่ครบ/);
    assert.doesNotMatch(t, /สัญญาณ/);
  }
  assert.match(thaiError(new TypeError('Failed to fetch'), undefined), /เซิร์ฟเวอร์คลาวด์/, 'ไม่รู้สถานะเน็ต = ไม่โทษผู้ใช้');
});

test('เครื่องออฟไลน์ → บอกว่าไม่มีอินเทอร์เน็ต', () => {
  for (const e of fails) assert.match(thaiError(e, false), /ไม่มีอินเทอร์เน็ต/);
});

test('หมดเวลา → ช้าเกินไป (สัญญาณอ่อนหรือเซิร์ฟเวอร์ไม่ตอบ)', () => {
  const e = Object.assign(new TypeError('เครือข่ายช้าเกินไป ลองใหม่ภายหลัง'), { timeout: true });
  assert.match(thaiError(e, true), /ช้าเกินไป/);
  assert.match(thaiError(e, false), /ไม่มีอินเทอร์เน็ต/);
});

test('TypeError จากบั๊กในโค้ด ไม่ถูกเหมาว่าเป็นปัญหาเน็ต · ข้อผิดพลาดอื่นยังแปลเหมือนเดิม', () => {
  assert.equal(thaiError(new TypeError("Cannot read properties of undefined (reading 'x')"), true),
    "ไม่สำเร็จ: Cannot read properties of undefined (reading 'x')");
  assert.match(thaiError(Object.assign(new Error('rate limit'), { status: 429 }), true), /ถี่เกินไป/);
  assert.match(thaiError(new Error('otp_expired'), true), /หมดอายุ/);
});
