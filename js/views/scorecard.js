// สกอร์การ์ดของรอบ: ตารางก๊วน หลุมที่ยังไม่จบ จบรอบ ลบรอบ
import * as st from '../state.js';
import { esc, header, toast, fmtDate } from '../ui.js';
import { roundScore, holeScore } from '../logic.js';
import {
  groupTableHtml, countsTableHtml, gridOf, shotLogging, myName, renameMe, NAME_MAX, extendInfo, extendRound, openList, finishHoles,
  trimGrid, unplayedInfo, playedOnly, setPlayedOnly, playedToggleHtml,
} from './group.js';
import { playersOf, fmtRanges, ME, fmtOver } from '../group.js';
import { deleteRound } from './main.js';
import { liveCardHtml, liveActions } from './live.js';

export function scorecardView([roundId], ctx) {
  const round = st.S.rounds.get(roundId);
  if (!round) return { html: `${header('ไม่พบรอบ')}<div class="page"><p>ไม่พบรอบนี้</p></div>` };
  const holes = st.holesOf(roundId);
  const total = roundScore(holes, st.shotsOf, st.penaltiesOf);
  const incomplete = holes.filter((h) => h.status !== 'done').length;
  const logShots = shotLogging(round);
  // จบรอบแล้ว: เลือกซ่อนหลุมที่ไม่มีใครจดสกอร์ได้ (เช่น จอง 18 หลุมแต่ตีได้ 9) · ระหว่างเล่นแสดงครบทุกหลุม
  const fullGrid = gridOf(round);
  const unplayed = round.status !== 'playing' ? unplayedInfo(fullGrid) : null;
  const grid = unplayed && playedOnly() ? trimGrid(round, fullGrid) : fullGrid;
  const games = Array.isArray(round.games) ? round.games : [];
  const myFlags = logShots ? holes.map((h) => {
    const shots = st.shotsOf(h.id);
    const f = [];
    if (h.status === 'incomplete') f.push('จดไม่ครบ');
    if (h.finish === 'picked_up') f.push('ยกลูก');
    const un = shots.filter((s) => s.assessment == null).length;
    if (un) f.push(`ไม่ประเมิน ${un}`);
    return f.length ? `หลุม ${h.number}: ${f.join(', ')}` : null;
  }).filter(Boolean) : [];
  const noPar = holes.filter((h) => h.par == null).length;
  // เล่นต่อ: เสนอเมื่อหลุมสุดท้ายจบแล้ว (หรือจบรอบแล้ว) กันกดเพิ่มหลุมโดยไม่ตั้งใจ
  const ext = holes.at(-1)?.status === 'done' || round.status !== 'playing' ? extendInfo(round) : null;
  // ระหว่างเล่น: บอกเฉพาะหลุมที่จดแล้วแต่ยังไม่จบ (ไม่นับหลุมที่กำลังเล่น) · จบรอบแล้ว: บอกหลุมที่ยังไม่มีสกอร์ด้วย
  const open = openList(round, grid);
  const myPending = open.find((x) => x.p.id === ME)?.pending ?? [];
  const openHtml = open.length ? `<div class="card warn open-holes">
      <b>⚠️ สกอร์รวมยังไม่ครบทุกหลุม</b>
      <p class="small">ตัวเลขจางในตาราง = หลุมที่จดแล้วแต่ยังไม่กดจบหลุม จึงยังไม่นับในรวม · สกอร์รวมที่ยังไม่ครบมีเครื่องหมาย *</p>
      ${open.map((x) => `<div class="open-row"><b>${esc(x.p.name)}</b>
        ${x.pending.length ? `<span class="small">ยังไม่จบ</span>${x.pending.map((h) => `<a class="mini" href="#/round/${roundId}/hole/${h.n}">หลุม ${h.n} · จดไว้ ${h.strokes} ›</a>`).join('')}` : ''}
        ${x.missing.length ? `<span class="small">ยังไม่มีสกอร์ หลุม ${fmtRanges(x.missing)}</span><a class="mini" href="#/round/${roundId}/hole/${x.missing[0]}">ไปกรอก ›</a>` : ''}
      </div>`).join('')}
      ${myPending.length ? `<button type="button" class="btn primary block" data-act="confirmPending">✓ ใช้สกอร์ที่จดไว้ จบหลุม ${fmtRanges(myPending.map((h) => h.n))}</button>` : ''}
    </div>` : '';
  return {
    html: `${header('สกอร์การ์ด', { back: '#/', sub: `${esc(round.course_name_snapshot)} · ${esc(fmtDate(round.played_at))}${round.tee_name ? ` · แท่น ${esc(round.tee_name)}` : ''}` })}
    <div class="page scorecard-page">
      <section class="card sc-top">
        <div class="row between">
          ${playersOf(round).length === 1
    ? (() => {
      // ยอดของฉันจากตาราง: รวมหลุมที่จดรายช็อตและหลุมที่ใส่แค่สกอร์
      const b = grid.total.byPlayer[ME];
      return `<div><span class="big-num">${b.count ? b.strokes : '–'}</span> <span class="topar">${b.count ? fmtOver(b.over) : ''}</span>
              <div class="small muted">นับ ${b.count}/${holes.length} หลุมที่จบแล้ว${total.penalties ? ` · ลูกโทษ ${total.penalties}` : ''}</div></div>`;
    })()
    : `<div><b>${esc(round.course_name_snapshot)}</b><div class="small muted">${grid.players.length} คน · ${holes.length} หลุม</div></div>`}
          <span class="badge ${round.status === 'playing' ? 'none' : round.status === 'complete' ? 'good' : 'bad'}">${round.status === 'playing' ? 'กำลังเล่น' : round.status === 'complete' ? 'จบรอบ' : 'จบรอบ (จดไม่ครบ)'}</span>
        </div>
        <div class="sc-actions">
          ${round.status === 'playing' && !incomplete
    ? `<button type="button" class="btn primary" data-act="finishRound">✓ จบรอบ</button>
             <a class="btn" href="#/round/${roundId}/hole/${round.current_hole || 1}">⛳ กลับหลุม ${round.current_hole || 1}</a>`
    : round.status === 'playing'
    ? `<a class="btn primary" href="#/round/${roundId}/hole/${round.current_hole || 1}">⛳ จดต่อ หลุม ${round.current_hole || 1}</a>
             <button type="button" class="btn stack" data-act="finishRound"><span>จบรอบ</span>${incomplete ? `<small>ยังไม่จบ ${incomplete} หลุม</small>` : ''}</button>`
    : `${logShots ? `<a class="btn primary" href="#/round/${roundId}/recap">📋 สรุปหลังรอบ</a>` : ''}
             <a class="btn${logShots ? '' : ' primary'}" href="#/round/${roundId}/share">📤 แชร์รูปสกอร์การ์ด</a>`}
        </div>
      </section>
      ${openHtml}
      ${grid.players.some((p) => p.id === ME && p.name === 'ฉัน') ? `<form class="card name-card" data-submit="setName">
        <b>ชื่อของคุณในสกอร์การ์ดยังเป็น “ฉัน”</b>
        <div class="row gap"><input class="input" name="myname" maxlength="${NAME_MAX}" required placeholder="ชื่อหรือชื่อเล่น" value="${myName() === 'ฉัน' ? '' : esc(myName())}"><button class="btn primary">บันทึก</button></div>
        <p class="note">ใช้ในรูปที่แชร์และรอบต่อ ๆ ไป รอบเก่าที่ใช้ “ฉัน” เปลี่ยนตามด้วย · แก้ภายหลังได้ที่ ตั้งค่า</p>
      </form>` : ''}
      ${ext ? `<button type="button" class="btn block extend-btn" data-act="extend"><b>🔁 ${esc(ext.th)}</b><small>${esc(ext.sub)}</small></button>` : ''}
      ${playedToggleHtml(unplayed)}
      ${groupTableHtml(round, grid)}
      <p class="note">แตะแถวเพื่อไปหลุมนั้น${noPar ? ` · ยังไม่มีพาร์ ${noPar} หลุม (<a href="#/round/${roundId}/pars">กรอกพาร์/HC</a>)` : ''}</p>
      <details class="card counts-wrap"><summary>นับเบอร์ดี้ พาร์ โบกี้ …</summary>${countsTableHtml(grid)}</details>

      <nav class="card list-menu" aria-label="เมนูรอบนี้">
        ${round.status === 'playing' ? `<a href="#/round/${roundId}/share"><span>📤 แชร์รูปสกอร์การ์ด</span><span aria-hidden="true">›</span></a>` : ''}
        ${games.length ? `<a href="#/round/${roundId}/games"><span>🎲 ผลเกม</span><small>${games.length} เกม</small><span aria-hidden="true">›</span></a>` : ''}
        ${logShots ? `<a href="#/round/${roundId}/plan"><span>🧭 แผนเกม 18 หลุม</span><span aria-hidden="true">›</span></a>` : ''}
        <a href="#/round/${roundId}/type"><span>⌨️ พิมพ์สกอร์ทั้งรอบ</span><small>เช่น 5 4 5 6 3 …</small><span aria-hidden="true">›</span></a>
        <a href="#/round/${roundId}/setup"><span>👥 ผู้เล่นและเกม</span><small>${grid.players.length} คน</small><span aria-hidden="true">›</span></a>
        <a href="#/round/${roundId}/pars"><span>⛳ พาร์ / HC</span>${noPar ? `<small>ยังไม่มี ${noPar} หลุม</small>` : ''}<span aria-hidden="true">›</span></a>
        ${logShots ? `<a href="#/round/${roundId}/summary"><span>📊 สถิติรายช็อตของฉัน</span><span aria-hidden="true">›</span></a>` : ''}
        ${round.status !== 'playing' ? '<button type="button" data-act="reopenRound"><span>✏️ กลับไปจดต่อ</span><span aria-hidden="true">›</span></button>' : ''}
      </nav>
      ${round.status === 'playing' || round.live_token ? liveCardHtml(round) : ''}
      ${myFlags.length ? `<details class="card small"><summary>ข้อมูลรายช็อตของฉันที่ยังไม่ครบ (${myFlags.length})</summary><ul>${myFlags.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></details>` : ''}
      <button type="button" class="linklike danger-link" data-act="deleteRound">ลบรอบนี้</button>
    </div>`,
    actions: {
      ...liveActions(ctx, roundId),
      goHole: (el) => ctx.go(`#/round/${roundId}/hole/${el.dataset.n}`),
      playedOnly: async (el) => { await setPlayedOnly(el.dataset.v === '1'); ctx.rerender(); },
      extend: async (el) => {
        if (el.disabled) return;
        el.disabled = true;
        const r = await extendRound(roundId);
        if (!r) { ctx.rerender(); return; }
        toast(`เพิ่มหลุม ${r.first}–${st.holesOf(roundId).length} แล้ว`, { label: 'เลิกทำ', run: async () => { await r.undo(); ctx.go(`#/round/${roundId}/card`); } });
        ctx.go(`#/round/${roundId}/hole/${r.first}`);
      },
      setName: async (form) => {
        if (await renameMe(form.myname.value, roundId)) toast('เปลี่ยนชื่อแล้ว');
        ctx.rerender();
      },
      confirmPending: async () => {
        const ids = myPending.map((h) => h.n);
        await finishHoles(roundId, ids);
        toast(`จบหลุม ${fmtRanges(ids)} ด้วยสกอร์ที่จดไว้แล้ว`);
        ctx.rerender();
      },
      finishRound: async () => {
        // หลุมที่จดแล้วแต่ลืมกดจบ: ถามครั้งเดียวว่าใช้สกอร์ที่จดไว้เลยไหม
        const pend = logShots ? st.holesOf(roundId).filter((h) => h.status === 'playing' && st.shotsOf(h.id).length) : [];
        if (pend.length) {
          const list = pend.map((h) => `หลุม ${h.number} (${holeScore(h, st.shotsOf(h.id), st.penaltiesOf(h.id)).total})`).join(', ');
          if (!confirm(`${list} ยังไม่ได้กดจบหลุม\nใช้สกอร์ที่จดไว้เป็นสกอร์สุดท้ายเลยไหม?\n(ยกเลิก = กลับไปแก้ก่อน)`)) return;
          await st.commit(pend.map((h) => st.patchOp('holes', h.id, { status: 'done', finish: 'holed' })));
        }
        const left = st.holesOf(roundId).filter((h) => h.status !== 'done').length;
        let status = 'complete';
        if (left) {
          if (!confirm(`ยังมี ${left} หลุมที่ไม่ได้จบ จะบันทึกรอบนี้เป็น “จบรอบ (จดไม่ครบ)” ต่อหรือไม่?`)) return;
          status = 'incomplete';
        }
        await st.patch('rounds', roundId, { status, finished_at: st.nowIso() });
        toast('บันทึกการจบรอบแล้ว');
        // จดรายช็อต: ไปหน้าสรุปหลังรอบเลย
        if (logShots) ctx.go(`#/round/${roundId}/recap`);
        else ctx.rerender();
      },
      reopenRound: async () => {
        await st.patch('rounds', roundId, { status: 'playing' });
        ctx.go(`#/round/${roundId}/hole/${round.current_hole || 1}`);
      },
      deleteRound: async () => {
        await deleteRound(roundId, { after: () => { if (location.hash.includes(roundId)) ctx.go('#/'); else ctx.rerender(); } });
      },
    },
  };
}
