// หน้าตัวอย่างรูปสกอร์การ์ดก่อนแชร์: เลือกแนวนอน 16:9 / แนวตั้ง ใส่รูปก๊วนและปรับตำแหน่งได้ แอปจำแบบที่เลือกล่าสุด
import * as st from '../state.js';
import { esc, header, toast } from '../ui.js';
import { LAYOUTS, renderScorecard, shareBlob, saveBlob } from '../share.js';
import { scorecardData, myName, renameMe, NAME_MAX, gridOf, openList, finishHoles, unplayedInfo, playedOnly, setPlayedOnly, playedToggleHtml } from './group.js';
import { playersOf, ME, fmtRanges } from '../group.js';
import { openCropper } from './cropper.js';
import { liveCardHtml, liveActions } from './live.js';

// รูปก๊วนเก็บไว้ในหน่วยความจำระหว่างเปิดแอปเท่านั้น ไม่บันทึกลงเครื่องหรือคลาวด์
const photos = new Map();
// ผู้เล่นที่แสดงในรูป ต่อรอบ (ไม่มี = ทุกคน) จำไว้ระหว่างเปิดแอป
const shown = new Map();

// ใช้ onload ไม่ใช้ img.decode(): decode ค้างไม่ตอบเมื่อหน้าอยู่เบื้องหลัง (เช่น ตอนเพิ่งกลับจากหน้าเลือกรูปของมือถือ)
async function loadPhoto(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
      if (img.complete && img.naturalWidth) resolve();
    });
    if (!img.naturalWidth) throw new Error('empty');
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น');
  }
  // crop แยกตามแนวรูป เพราะกรอบรูปแนวนอนกับแนวตั้งสัดส่วนต่างกัน
  return { img, url, crop: {}, openCrop: true };
}

function dropPhoto(roundId) {
  const ph = photos.get(roundId);
  if (ph) URL.revokeObjectURL(ph.url);
  photos.delete(roundId);
}

export function shareView([roundId], ctx) {
  const round = st.S.rounds.get(roundId);
  if (!round) return { html: `${header('ไม่พบรอบ')}<div class="page"><p>ไม่พบรอบนี้</p></div>` };
  let layout = st.setting('share_layout', 'landscape');
  if (!LAYOUTS.some((o) => o.v === layout)) layout = 'landscape';
  const ph = photos.get(roundId) ?? null;
  const players = playersOf(round, myName());
  const showIds = () => {
    const s = shown.get(roundId);
    const ids = s ? players.filter((p) => s.includes(p.id)).map((p) => p.id) : [];
    return ids.length ? ids : players.map((p) => p.id);
  };
  // หลุมที่ยังไม่มีใคร (ในรูป) จดสกอร์: เลือกซ่อนได้ (จำค่าไว้)
  const unplayed = unplayedInfo(gridOf(round), showIds());
  const dataNow = () => scorecardData(round, { show: showIds(), playedOnly: !!unplayed && playedOnly() });
  // ก่อนแชร์: สกอร์ที่ยังไม่นับในยอดรวมของคนในรูป (หลุมที่จดไว้แต่ยังไม่กดจบ / หลุมที่ไม่มีสกอร์หลังจบรอบ)
  const open = openList(round, dataNow().grid);
  const myPending = open.find((x) => x.p.id === ME)?.pending ?? [];
  const openHtml = open.length ? `<div class="card warn share-open">
      <b>⚠️ สกอร์รวมในรูปยังไม่ครบ</b>
      ${open.map((x) => `<div class="small">${esc(x.p.name)}: ${[
    x.pending.length ? `หลุม ${x.pending.map((h) => `${h.n} (จดไว้ ${h.strokes})`).join(', ')} ยังไม่จบ` : '',
    x.missing.length ? `ไม่มีสกอร์หลุม ${fmtRanges(x.missing)}` : '',
  ].filter(Boolean).join(' · ')}</div>`).join('')}
      <p class="note">หลุมเหล่านี้ไม่นับในยอดรวม ยอดในรูปจะมี * และคนนั้นไม่ได้จัดอันดับ</p>
      ${myPending.length ? `<button type="button" class="btn primary block" data-act="finishPending">✓ ใช้สกอร์ที่จดไว้ จบหลุม ${fmtRanges(myPending.map((h) => h.n))}</button>` : ''}
      <a class="btn block" href="#/round/${roundId}/card">${myPending.length ? 'แก้ที่สกอร์การ์ด (เช่น ลืมจดพัต)' : 'ไปกรอกที่สกอร์การ์ด'} ›</a>
    </div>` : '';
  const hasMe = players.some((p) => p.id === ME);
  const onlyMe = () => { const ids = showIds(); return ids.length === 1 && ids[0] === ME; };
  const allShown = () => showIds().length === players.length;
  let img = null;          // { blob, url }
  let root = null;
  let seq = 0;
  let alive = true;
  let lastRect = null;     // กรอบรูปก๊วนในรูปล่าสุด
  let wantCrop = false;
  const fileName = () => `scorecard-${round.played_at}-${layout}.${img?.blob.type === 'image/jpeg' ? 'jpg' : 'png'}`;

  const setBusy = (busy) => {
    root.querySelectorAll('[data-act="share"], [data-act="save"]').forEach((b) => { b.disabled = busy; });
    root.querySelector('#share-preview').classList.toggle('loading', busy);
  };

  const cropFor = (p) => p.crop[layout] ?? p.crop[layout === 'portrait' ? 'landscape' : 'portrait'] ?? { cx: 0.5, cy: 0.5, zoom: 1 };

  function openCrop() {
    const p = photos.get(roundId);
    if (!p) return;
    if (!lastRect) { wantCrop = true; return; }   // รอให้รูปตัวอย่างเสร็จก่อน จะได้รู้สัดส่วนกรอบ
    openCropper({
      url: p.url, iw: p.img.naturalWidth, ih: p.img.naturalHeight, aspect: lastRect.w / lastRect.h, crop: cropFor(p),
      onDone: (c) => { p.crop = { ...p.crop, [layout]: c }; paint(); },
    });
  }

  async function paint() {
    const my = ++seq;
    setBusy(true);
    const box = root.querySelector('#share-preview');
    box.className = `share-preview loading ${layout}`;
    lastRect = null;
    try {
      const p = photos.get(roundId);
      const out = await renderScorecard(dataNow(), layout, { photo: p?.img ?? null, crop: p ? cropFor(p) : {} });
      if (!alive || my !== seq) return;
      if (img) URL.revokeObjectURL(img.url);
      img = { blob: out.blob, url: URL.createObjectURL(out.blob) };
      const r = out.photoRect;
      const pct = (a, b) => `${((a / b) * 100).toFixed(3)}%`;
      box.innerHTML = `<div class="pv"><img src="${img.url}" width="${out.width}" height="${out.height}" alt="ตัวอย่างรูปสกอร์การ์ด${layout === 'portrait' ? 'แนวตั้ง' : 'แนวนอน'}">
        ${r ? `<button type="button" class="photo-hit" data-act="photoCrop" aria-label="แตะเพื่อปรับตำแหน่งรูปก๊วน" style="left:${pct(r.x, r.W)};top:${pct(r.y, r.H)};width:${pct(r.w, r.W)};height:${pct(r.h, r.H)}"><span>✂️ ปรับตำแหน่ง</span></button>` : ''}</div>`;
      root.querySelector('#share-size').textContent = `${out.width} × ${out.height} px`;
      setBusy(false);
      lastRect = r;
      if (r && (wantCrop || p?.openCrop)) {
        wantCrop = false;
        if (p) p.openCrop = false;
        openCrop();
      }
    } catch (err) {
      if (!alive || my !== seq) return;
      box.innerHTML = `<p class="muted">สร้างรูปไม่สำเร็จ: ${esc(err.message || err)}</p>`;
    }
  }

  const ori = (v) => `<span class="ori ori-${v}" aria-hidden="true"></span>`;
  const fileInput = '<input type="file" accept="image/*" hidden data-change="photo">';
  const gamesHidden = !allShown() && Array.isArray(round.games) && round.games.length;
  const whoHtml = players.length > 1 ? `<div class="card share-who">
      <b>แสดงในรูป</b>
      <div class="chips">
        <button type="button" class="chip${allShown() ? ' on' : ''}" data-act="whoAll">ทั้งก๊วน (${players.length} คน)</button>
        ${hasMe ? `<button type="button" class="chip${onlyMe() ? ' on' : ''}" data-act="whoMe">เฉพาะของฉัน</button>` : ''}
      </div>
      <div class="chips">${players.map((p) => `<button type="button" class="chip${showIds().includes(p.id) ? ' on' : ''}" data-act="whoToggle" data-pid="${esc(p.id)}" aria-pressed="${showIds().includes(p.id)}">${showIds().includes(p.id) ? '✓ ' : ''}${esc(p.name)}</button>`).join('')}</div>
      ${gamesHidden ? '<p class="note">ผลเกมที่มีคนที่ซ่อนอยู่จะไม่แสดงในรูป</p>' : ''}
    </div>` : '';
  const nameHtml = hasMe ? `<label class="lbl share-name">ชื่อของคุณในรูป
      <input class="input" value="${esc(players.find((p) => p.id === ME).name)}" maxlength="${NAME_MAX}" data-change="myName" placeholder="ชื่อที่จะแสดงในสกอร์การ์ด"></label>` : '';
  return {
    html: `${header('แชร์สกอร์การ์ด', { back: `#/round/${roundId}/card`, sub: esc(round.course_name_snapshot) })}
    <div class="page">
      <div class="seg" role="radiogroup" aria-label="รูปแบบรูป">
        ${LAYOUTS.map((o) => `<button type="button" class="seg-btn${o.v === layout ? ' on' : ''}" role="radio" aria-checked="${o.v === layout}"
          data-act="layout" data-v="${o.v}">${ori(o.v)}${o.th}</button>`).join('')}
      </div>
      ${openHtml}
      ${whoHtml}
      ${playedToggleHtml(unplayed, { title: 'หลุมในรูป' })}
      ${nameHtml}
      ${ph ? `<div class="card photo-pick">
          <img class="photo-thumb" src="${ph.url}" alt="รูปก๊วนที่เลือก">
          <div class="grow"><b>รูปก๊วน</b><span class="small muted">ใส่ในรูปสกอร์การ์ดเท่านั้น ไม่ได้เก็บไว้ในแอป</span>
            <div class="row gap wrap">
              <button type="button" class="mini primary" data-act="photoCrop">✂️ ปรับตำแหน่ง</button>
              <label class="mini file-btn">เปลี่ยนรูป${fileInput}</label>
              <button type="button" class="mini danger" data-act="photoDel">เอาออก</button>
            </div></div>
        </div>`
    : `<label class="btn block file-btn">📷 ใส่รูปก๊วน (ไม่บังคับ)${fileInput}</label>`}
      <div id="share-preview" class="share-preview loading ${layout}"><span class="muted small">กำลังสร้างรูป…</span></div>
      <p class="note center"><span id="share-size"></span> · แนวนอน 16:9 เหมาะดูในแชตและโพสต์ แนวตั้งเหมาะกับสตอรี่</p>
      <div class="action-grid">
        <button type="button" class="btn primary" data-act="share" disabled>📤 แชร์รูปนี้</button>
        <button type="button" class="btn" data-act="save" disabled>💾 บันทึกรูป</button>
        <a class="btn" href="#/round/${roundId}/card">กลับสกอร์การ์ด</a>
      </div>
      ${liveCardHtml(round)}
    </div>`,
    mount(el) { root = el; paint(); },
    unmount() {
      alive = false;
      if (img) URL.revokeObjectURL(img.url);
      document.querySelector('#cropper [data-q="cancel"]')?.click();   // ออกจากหน้านี้ ปิดหน้าปรับรูปด้วย
    },
    actions: {
      ...liveActions(ctx, roundId),
      layout: async (el) => {
        if (el.dataset.v === layout) return;
        layout = el.dataset.v;
        root.querySelectorAll('.seg-btn').forEach((b) => {
          const on = b.dataset.v === layout;
          b.classList.toggle('on', on);
          b.setAttribute('aria-checked', String(on));
        });
        paint();
        await st.setSetting('share_layout', layout);
      },
      photo: async (el) => {
        const file = el.files?.[0];
        if (!file) return;
        const loaded = await loadPhoto(file);
        dropPhoto(roundId);
        photos.set(roundId, loaded);
        ctx.rerender();
      },
      photoCrop: () => openCrop(),
      finishPending: async (el) => {
        if (el.disabled) return;
        el.disabled = true;
        const nums = myPending.map((h) => h.n);
        await finishHoles(roundId, nums);
        toast(`จบหลุม ${fmtRanges(nums)} ด้วยสกอร์ที่จดไว้แล้ว · สร้างรูปใหม่ให้แล้ว`);
        ctx.rerender();
      },
      playedOnly: async (el) => { await setPlayedOnly(el.dataset.v === '1'); ctx.rerender(); },
      whoAll: () => { shown.delete(roundId); ctx.rerender(); },
      whoMe: () => { shown.set(roundId, [ME]); ctx.rerender(); },
      whoToggle: (el) => {
        const ids = showIds();
        const next = ids.includes(el.dataset.pid) ? ids.filter((x) => x !== el.dataset.pid) : [...ids, el.dataset.pid];
        if (!next.length) { toast('ต้องมีอย่างน้อย 1 คนในรูป'); return; }
        if (next.length === players.length) shown.delete(roundId); else shown.set(roundId, next);
        ctx.rerender();
      },
      myName: async (el) => {
        if (await renameMe(el.value, roundId)) toast('เปลี่ยนชื่อแล้ว');
        ctx.rerender();
      },
      photoDel: () => {
        dropPhoto(roundId);
        ctx.rerender();
      },
      share: async () => {
        if (!img) return;
        const r = await shareBlob(img.blob, fileName(), `สกอร์การ์ด ${round.course_name_snapshot}`);
        if (r === 'downloaded') toast('บันทึกรูปแล้ว ส่งเข้า LINE ได้จากคลังรูป/ดาวน์โหลด');
      },
      save: () => {
        if (!img) return;
        saveBlob(img.blob, fileName());
        toast('บันทึกรูปแล้ว');
      },
    },
  };
}
