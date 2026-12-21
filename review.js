// Review notes for the Matt Schick Productions page (loaded only with ?review in the link).
// The page plays as it always does. Wherever the reviewer stops scrolling is the moment a note is about: "Add note"
// freezes that exact frame, lets them drag a box over the picture and write; Save plays on. Every note sits in the side
// list (a sheet on a phone); clicking one puts the page back on its frame with its box. Send posts them to a Google
// Sheet (an Apps Script web app) that Claude reads. Notes are kept in this browser until sent, and stay listed (marked
// Sent) afterwards; nothing is lost on a reload. Each note carries the exact frame (time, wipe, scroll) so Claude can
// put the page back on it.
(() => {
  'use strict';
  // The web app's URL (ends in /exec), from the one-time Sheet setup (review-notes/ in the project). Empty: Send says the Sheet is not linked yet.
  const NOTES_URL = 'https://script.google.com/macros/s/AKfycbwuHAEBkOlX5vSWqgI5hYDZSM0jk90o7swrGBVkER12PRKy8MVBO7mPE5qFvvxZJ0Uddg/exec';
  const KEY = 'msp-review-1';                  // must match KEY in review-notes/Code.gs
  const VERSION = 'v10, live page (20 Dec 2026)';
  const STORE = 'msp-review-notes', NAME = 'msp-review-name';
  const q = new URLSearchParams(location.search), TEST = q.has('reviewtest');
  const $ = (sel, el = document) => el.querySelector(sel);
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const fmt = T => `${T.toFixed(2)} s`;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const device = () => /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'computer';

  let notes = []; try { notes = JSON.parse(localStorage.getItem(STORE) || '[]'); } catch (_) {}
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(notes)); } catch (_) {} };

  // ---------- look ----------
  const css = document.createElement('style');
  css.textContent = `
  :root { --rv-w: 340px; --rv-acc: #00A8FF; }
  .rv-bar, .rv-panel, .rv-toast { font: 500 13px/1.35 var(--sans); color: #fff; -webkit-font-smoothing: antialiased; }
  /* The two buttons float over the page, centred on it */
  .rv-bar { position: fixed; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom)); z-index: 60; transform: translateX(-50%);
    display: flex; gap: 6px; padding: 6px; border-radius: 16px; background: rgba(14,14,18,.82);
    -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4);
    border: 1px solid rgba(255,255,255,.12); box-shadow: 0 10px 40px rgba(0,0,0,.35); }
  body.rv-side .rv-bar { left: calc((100% - var(--rv-w)) / 2); }
  body.rv-side { margin-right: var(--rv-w); }
  body.rv-side .top { right: var(--rv-w); }
  .rv-btn { appearance: none; border: 0; border-radius: 10px; height: 40px; padding: 0 16px; background: rgba(255,255,255,.12); color: #fff;
    font: 600 14px/1 var(--sans); cursor: pointer; white-space: nowrap; transition: transform .15s ease, background-color .2s ease; }
  .rv-btn:active { transform: scale(.94); }
  .rv-btn.main { background: #fff; color: #111; }
  .rv-btn.acc { background: var(--rv-acc); color: #fff; }
  .rv-btn:disabled { opacity: .4; cursor: default; transform: none; }
  .rv-row { display: flex; gap: 6px; }
  .rv-row1 { display: contents; }
  #rv-exit { order: 9; }
  .rv-icon { width: 40px; padding: 0; display: grid; place-items: center; }
  .rv-icon svg { width: 17px; height: 17px; }
  .rv-seg { display: flex; padding: 3px; border-radius: 11px; background: rgba(255,255,255,.1); }
  .rv-seg button { appearance: none; border: 0; border-radius: 8px; height: 34px; padding: 0 12px; background: transparent; color: rgba(255,255,255,.75);
    font: 600 13px/1 var(--sans); cursor: pointer; transition: background-color .2s ease, color .2s ease; }
  .rv-seg button[aria-pressed="true"] { background: rgba(255,255,255,.92); color: #111; }
  /* Auto-scroll switch in the bottom pill; its explanation shows above the pill for a moment, then fades */
  .rv-seg .lab { align-self: center; padding: 0 8px 0 6px; color: rgba(255,255,255,.75); font: 600 13px/1 var(--sans); white-space: nowrap; }
  .rv-hint { position: fixed; left: 50%; bottom: calc(86px + env(safe-area-inset-bottom)); z-index: 60; transform: translate(-50%, 8px); opacity: 0;
    width: max-content; max-width: min(440px, calc(100vw - 32px)); padding: 9px 14px; border-radius: 12px; background: rgba(14,14,18,.86); color: rgba(255,255,255,.85);
    font: 500 12.5px/1.35 var(--sans); text-align: center; pointer-events: none; transition: opacity .35s ease, transform .45s cubic-bezier(.2,.8,.2,1);
    -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); border: 1px solid rgba(255,255,255,.1); }
  .rv-hint.on { opacity: 1; transform: translate(-50%, 0); }
  body.rv-side .rv-hint { left: calc((100% - var(--rv-w)) / 2); }
  .rv-edgetop { position: fixed; top: 50%; right: 14px; z-index: 63; width: 44px; height: 44px; border-radius: 50%; transform: translateY(-50%);
    background: rgba(30,30,36,.92); border: 1px solid rgba(255,255,255,.16); box-shadow: 0 6px 24px rgba(0,0,0,.4); }
  body.rv-side .rv-edgetop { right: var(--rv-w); transform: translate(50%, -50%); }
  .rv-count { min-width: 22px; height: 22px; padding: 0 6px; border-radius: 11px; background: var(--rv-acc); color: #fff; font: 700 12px/22px var(--sans);
    display: inline-block; text-align: center; margin-left: 8px; }

  /* The frozen frame: drag on it to mark a spot (only while a note is being written) */
  .rv-draw { position: fixed; left: 0; top: 0; right: 0; bottom: 0; z-index: 55; pointer-events: none; }
  body.rv-side .rv-draw { right: var(--rv-w); }
  body.rv-composing .rv-draw { pointer-events: auto; cursor: crosshair; touch-action: none; }
  .rv-draw::after { content: ""; position: absolute; inset: 0; border: 2px solid var(--rv-acc); opacity: 0; transition: opacity .25s ease; pointer-events: none; }
  body.rv-composing .rv-draw::after { opacity: .6; }
  .rv-box { position: absolute; border: 2px solid var(--rv-acc); background: rgba(0,168,255,.12); border-radius: 4px; pointer-events: none; }
  .rv-box b { position: absolute; left: -2px; top: -24px; height: 22px; min-width: 22px; padding: 0 6px; border-radius: 6px 6px 6px 0;
    background: var(--rv-acc); color: #fff; font: 700 12px/22px var(--sans); text-align: center; }
  .rv-box.rv-pending { border-style: dashed; }   /* not .draft: the page already hides .draft (its own controls) */

  .rv-panel { position: fixed; top: 0; right: 0; bottom: 0; width: var(--rv-w); z-index: 61; display: flex; flex-direction: column;
    background: #121216; border-left: 1px solid rgba(255,255,255,.08); transform: translateX(100%); transition: transform .4s cubic-bezier(.2,.8,.2,1); }
  body.rv-side .rv-panel, body.rv-sheet .rv-panel { transform: none; }
  .rv-head { padding: 16px 16px 12px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid rgba(255,255,255,.08); }
  .rv-head h2 { font: 600 16px/1.2 var(--sans); flex: 1; }
  .rv-name { width: 100%; height: 38px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.06);
    color: #fff; padding: 0 12px; font: 500 14px/1 var(--sans); }
  .rv-who { padding: 12px 16px; border-bottom: 1px solid rgba(255,255,255,.08); }
  .rv-list { flex: 1; overflow-y: auto; padding: 8px 10px; -webkit-overflow-scrolling: touch; }
  .rv-empty { color: rgba(255,255,255,.5); padding: 24px 8px; text-align: center; }
  .rv-note { display: grid; grid-template-columns: 26px 1fr; gap: 4px 10px; padding: 10px 8px; border-radius: 12px; cursor: pointer; transition: background-color .2s ease; }
  .rv-note:hover, .rv-note.on { background: rgba(255,255,255,.06); }
  .rv-note .n { width: 24px; height: 24px; border-radius: 50%; background: var(--rv-acc); font: 700 12px/24px var(--sans); text-align: center; }
  .rv-note.sent .n { background: #6b6b75; }
  .rv-note .meta { display: flex; gap: 8px; align-items: center; color: rgba(255,255,255,.55); font-size: 12px; }
  .rv-note .meta .act { margin-left: auto; display: flex; gap: 4px; }
  .rv-note .meta .act button { appearance: none; border: 0; background: none; color: rgba(255,255,255,.6); font: 600 12px/1 var(--sans); padding: 4px 6px; border-radius: 6px; cursor: pointer; }
  .rv-note .meta .act button:hover { background: rgba(255,255,255,.1); color: #fff; }
  .rv-note .txt { grid-column: 2; white-space: pre-wrap; word-break: break-word; }
  .rv-sent-head { color: rgba(255,255,255,.45); font-size: 12px; padding: 14px 8px 4px; }
  .rv-compose { padding: 12px 16px; border-top: 1px solid rgba(255,255,255,.08); display: none; gap: 8px; flex-direction: column; background: #17171c; }
  body.rv-composing .rv-compose { display: flex; }
  .rv-compose .meta { color: rgba(255,255,255,.6); font-size: 12px; }
  .rv-compose textarea { width: 100%; min-height: 88px; resize: vertical; border-radius: 10px; border: 1px solid rgba(255,255,255,.18);
    background: rgba(255,255,255,.06); color: #fff; padding: 10px 12px; font: 500 14px/1.4 var(--sans); }
  .rv-compose .row { display: flex; gap: 8px; justify-content: flex-end; }
  .rv-foot { padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid rgba(255,255,255,.08); display: grid; gap: 8px; }
  .rv-foot .status { color: rgba(255,255,255,.6); font-size: 12px; min-height: 16px; }
  .rv-foot .status.bad { color: #ff8a80; }
  .rv-foot .status.good { color: #7ee2a8; }
  .rv-foot .rv-btn.acc { height: 44px; }
  body.rv-composing .rv-foot .rv-btn.acc { display: none; }
  .rv-toast { position: fixed; left: 50%; bottom: calc(84px + env(safe-area-inset-bottom)); z-index: 70; transform: translate(-50%, 20px); opacity: 0;
    display: flex; gap: 14px; align-items: center; padding: 10px 10px 10px 16px; border-radius: 14px; background: rgba(30,30,36,.95);
    box-shadow: 0 10px 40px rgba(0,0,0,.4); transition: opacity .25s ease, transform .35s cubic-bezier(.2,.8,.2,1); pointer-events: none; }
  .rv-toast.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  .rv-toast .rv-btn { height: 32px; }
  .draft { display: none !important; }

  /* Phone and narrow windows: the list is a sheet over the bottom of the page; the buttons step aside while it is up */
  @media (max-width: 899px) {
    :root { --rv-w: 100%; }
    .rv-panel { top: auto; height: min(62svh, 560px); border-left: 0; border-top: 1px solid rgba(255,255,255,.1);
      border-radius: 18px 18px 0 0; transform: translateY(110%); }
    body.rv-sheet .rv-bar { opacity: 0; pointer-events: none; }
    .rv-bar { flex-direction: column; align-items: stretch; }
    .rv-row1 { display: flex; gap: 6px; } .rv-row1 .rv-seg { flex: 1; } #rv-exit { order: 0; }
    .rv-wide { display: none; } #rv-list-btn .rv-count { margin-left: 0; }
    .rv-hint { bottom: calc(132px + env(safe-area-inset-bottom)); }
    .rv-edgetop { display: none; }   /* a phone has the pill's own button */
    .rv-seg .lab .long { display: none; }
    .rv-seg button { flex: 1; }
    /* Writing a note on a phone: only the note box shows, so the box drawn on the picture stays in view */
    body.rv-composing .rv-panel { height: auto; }
    body.rv-composing .rv-head, body.rv-composing .rv-who, body.rv-composing .rv-list, body.rv-composing .rv-foot { display: none; }
    .rv-compose { border-top: 0; border-radius: 18px 18px 0 0; padding-bottom: calc(12px + env(safe-area-inset-bottom)); }
  }`;
  document.head.appendChild(css);

  // ---------- markup ----------
  const bar = document.createElement('div'); bar.className = 'rv-bar';
  const UP = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3.5M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  bar.innerHTML = `<div class="rv-row1"><div class="rv-seg" id="rv-layout" role="group" aria-label="Layout">
      <button data-v="hex" title="Staggered rows">Honeycomb</button><button data-v="square" title="Straight rows and columns">Box</button></div>
      <button class="rv-btn" id="rv-exit" title="Close the notes view (your notes stay saved in this browser)">Exit</button></div>
    <div class="rv-row"><div class="rv-seg" id="rv-autoseg" role="group" aria-label="Auto-scroll" title="Auto-scroll: off lets you stop on any frame for a note">
      <span class="lab">Auto<span class="long">-scroll</span></span><button data-v="on">On</button><button data-v="off">Off</button></div>
    <button class="rv-btn rv-icon" id="rv-top" title="Back to the top" aria-label="Back to the top">${UP}</button>
    <button class="rv-btn main" id="rv-add" title="Freeze this moment and write a note">Add note</button>
    <button class="rv-btn" id="rv-list-btn" title="Show or hide the notes" aria-label="Notes"><span class="rv-wide">Notes</span><span class="rv-count" id="rv-count">0</span></button></div>`;
  // The switch for auto-scroll,
  // with one line on when to turn it off.
  // (moved into the bottom pill 12 Dec: "so that he can actually get a clear image of the page without something
  // blocking it"); its one line of help shows above the pill on opening and after each change, then fades.
  const autoBox = document.createElement('div'); autoBox.className = 'rv-hint'; autoBox.id = 'rv-autohint';
  // A second back-to-top on the divider between the page and the notes, halfway down.
  const edgeTop = document.createElement('button'); edgeTop.className = 'rv-btn rv-icon rv-edgetop'; edgeTop.title = 'Back to the top'; edgeTop.setAttribute('aria-label', 'Back to the top');
  edgeTop.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3.5M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const draw = document.createElement('div'); draw.className = 'rv-draw'; draw.id = 'rv-draw';
  const panel = document.createElement('aside'); panel.className = 'rv-panel'; panel.setAttribute('aria-label', 'Review notes');
  panel.innerHTML = `<div class="rv-head"><h2>Review notes</h2><button class="rv-btn" id="rv-close">Hide</button></div>
    <div class="rv-who"><input class="rv-name" id="rv-name" placeholder="Your name" autocomplete="name" maxlength="80"></div>
    <div class="rv-list" id="rv-list"></div>
    <div class="rv-compose" id="rv-compose">
      <div class="meta" id="rv-c-box"></div>
      <textarea id="rv-text" placeholder="What should change here?" maxlength="4000"></textarea>
      <div class="row"><button class="rv-btn" id="rv-cancel">Cancel</button><button class="rv-btn main" id="rv-save">Save note</button></div>
    </div>
    <div class="rv-foot"><div class="status" id="rv-status"></div>
      <button class="rv-btn acc" id="rv-send">Send notes</button></div>`;
  const toast = document.createElement('div'); toast.className = 'rv-toast'; toast.innerHTML = '<span id="rv-toast-t"></span><button class="rv-btn" id="rv-undo">Undo</button>';
  document.body.append(draw, autoBox, bar, panel, toast, edgeTop);

  // ---------- state ----------
  const page = () => window.VIDEO && window.VIDEO.page;
  let held = null;                 // the frozen frame (while writing a note, or looking at one from the list)
  let draft = null;                // the note being written: { box, frame, screen, editing }
  let dragBox = null, selected = null, extra = null;   // extra: a box Claude puts up with REVIEW.show
  const wide = () => innerWidth >= 900;

  function layout(open) {
    // Wide: the list sits beside the page and the page lays itself out in the space left; narrow: a sheet over it.
    const side = wide() && open, sheet = !wide() && open;
    const was = document.body.classList.contains('rv-side');
    document.body.classList.toggle('rv-side', side);
    document.body.classList.toggle('rv-sheet', sheet);
    if (was !== side && window.VIDEO && window.VIDEO.replan) { window.VIDEO.replan(); if (held) page().seek(held); }
    if (wide()) try { localStorage.setItem('msp-review-open', open ? '1' : '0'); } catch (_) {}
  }
  // A wide screen remembers whether the list was open; a phone always starts with the page in full view.
  const open = (() => { if (!wide()) return false; try { return localStorage.getItem('msp-review-open') !== '0'; } catch (_) { return true; } })();
  const isOpen = () => document.body.classList.contains('rv-side') || document.body.classList.contains('rv-sheet');

  // Freeze a frame (the one on screen now, or a note's), exactly, until resume().
  function freeze(frame) {
    const p = page(); if (!p) return;
    held = frame || p.now();
    window.VIDEO.hold = held;
    if (frame) p.seek(frame);
    paint();
  }
  // Back to the live page from the frozen frame, so the next scroll carries on from where it stood.
  function resume() {
    if (draft) { if (!draft.editing && $('#rv-text').value.trim()) saveDraft(false); else endDraft(); }
    if (!held) return;
    page().seek(held);
    held = null; window.VIDEO.hold = null; selected = null; extra = null;
    list(); paint();
  }

  // ---------- drawing a box ----------
  const rect = () => draw.getBoundingClientRect();
  draw.addEventListener('pointerdown', e => {
    if (!draft) return;
    const r = rect();
    dragBox = { x0: (e.clientX - r.left) / r.width, y0: (e.clientY - r.top) / r.height, x1: null, y1: null };
    draw.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  draw.addEventListener('pointermove', e => {
    if (!dragBox) return;
    const r = rect();
    dragBox.x1 = clamp((e.clientX - r.left) / r.width); dragBox.y1 = clamp((e.clientY - r.top) / r.height);
    paint();
  });
  draw.addEventListener('pointerup', () => {
    if (!dragBox) return;
    const b = dragBox; dragBox = null;
    if (b.x1 === null) { paint(); return; }                      // a tap, not a drag: nothing to mark
    const box = { x: Math.min(b.x0, b.x1), y: Math.min(b.y0, b.y1), w: Math.abs(b.x1 - b.x0), h: Math.abs(b.y1 - b.y0) };
    if (box.w < 0.01 || box.h < 0.01) { paint(); return; }
    draft.box = box; composeMeta(); paint();
    $('#rv-text').focus({ preventScroll: true });   // inside the gesture, so an iPhone opens its keyboard
  });
  draw.addEventListener('pointercancel', () => { dragBox = null; paint(); });

  // ---------- writing a note ----------
  function stageSize() { const r = rect(); return { w: Math.round(r.width), h: Math.round(r.height), device: device(), dpr: devicePixelRatio || 1 }; }
  function composeMeta() { $('#rv-c-box').textContent = draft && draft.box ? 'Box drawn. Drag again to redo it.' : 'Type a note about this frame. Optional: drag on the picture to mark a spot.'; }
  function startDraft() {
    if (!held) freeze();
    if (!draft) draft = { box: null, frame: held, screen: stageSize() };
    document.body.classList.add('rv-composing');
    if (!isOpen()) layout(true);
    composeMeta(); paint();
    if (wide()) $('#rv-text').focus({ preventScroll: true });   // on a phone the keyboard waits until the box is drawn
  }
  function endDraft() {
    draft = null; $('#rv-text').value = '';
    document.body.classList.remove('rv-composing');
    paint();
  }
  function saveDraft(andResume = true) {
    const txt = $('#rv-text').value.trim();
    if (!txt) { $('#rv-text').focus(); return; }
    if (draft.editing) {
      const n = notes.find(x => x.id === draft.editing);
      if (n && !n.sent) { n.text = txt; n.box = draft.box; }
    } else {
      notes.push({ id: uid(), created: new Date().toISOString(), T: draft.frame.T, frame: Object.assign({ layout: layoutNow() }, draft.frame), box: draft.box, screen: draft.screen, text: txt, sent: null });
    }
    save(); endDraft(); list();
    if (andResume) { if (!wide()) layout(false); resume(); }
  }
  $('#rv-save').onclick = () => saveDraft();
  $('#rv-cancel').onclick = () => { endDraft(); if (!wide()) layout(false); resume(); };
  $('#rv-text').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveDraft(); }
    if (e.key === 'Escape') { e.preventDefault(); $('#rv-cancel').click(); }
  });

  // ---------- the list ----------
  const order = () => notes.slice().sort((a, b) => a.T - b.T || a.created.localeCompare(b.created));
  const numberOf = n => order().indexOf(n) + 1;
  function list() {
    const el = $('#rv-list');
    const mine = order(), open = mine.filter(n => !n.sent), sent = mine.filter(n => n.sent);
    const item = n => `<div class="rv-note${n.sent ? ' sent' : ''}${selected === n.id ? ' on' : ''}" data-id="${n.id}">
      <span class="n">${numberOf(n)}</span>
      <div class="meta">${n.box ? '<span>Box</span>' : '<span>No box</span>'}<span>${esc(n.screen.device)}</span>
        <span class="act">${n.sent ? `<span>Sent ${new Date(n.sent.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${new Date(n.sent.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>` : '<button data-act="edit">Edit</button><button data-act="del">Delete</button>'}</span></div>
      <div class="txt">${esc(n.text)}</div></div>`;
    el.innerHTML = !notes.length
      ? '<div class="rv-empty">Stop where you want to comment and press Add note. Drag a box over what you mean, or just type a note about the whole frame. Tip: turn Auto-scroll off (bottom) to stop on any frame.</div>'
      : open.map(item).join('') + (sent.length ? `<div class="rv-sent-head">Sent</div>${sent.map(item).join('')}` : '');
    $('#rv-count').textContent = open.length;
    $('#rv-send').disabled = !open.length;
    $('#rv-send').textContent = open.length ? `Send ${open.length} note${open.length === 1 ? '' : 's'}` : 'Send notes';
  }
  $('#rv-list').addEventListener('click', e => {
    const row = e.target.closest('.rv-note'); if (!row) return;
    const n = notes.find(x => x.id === row.dataset.id); if (!n) return;
    const act = e.target.closest('button') && e.target.closest('button').dataset.act;
    if (act === 'del') return remove(n);
    show(n);
    if (act === 'edit') { draft = { box: n.box, frame: n.frame, screen: n.screen, editing: n.id }; $('#rv-text').value = n.text; startDraft(); }
  });
  // Put the page back on a note's frame, with its box; scrolling or "Back to page" plays on.
  function show(n) {
    if (draft) { if (!draft.editing && $('#rv-text').value.trim()) saveDraft(false); else endDraft(); }
    selected = n.id; extra = null;
    if (n.frame.layout && n.frame.layout !== layoutNow()) setLayout(n.frame.layout);
    freeze(n.frame);
    list();
  }
  let undoTimer = 0, undone = null;
  function remove(n) {
    const i = notes.indexOf(n); notes.splice(i, 1); save(); list(); paint();
    undone = { n, i };
    $('#rv-toast-t').textContent = 'Note deleted';
    toast.classList.add('on'); clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { toast.classList.remove('on'); undone = null; }, 6000);
  }
  $('#rv-undo').onclick = () => {
    if (!undone) return;
    notes.splice(undone.i, 0, undone.n); save(); list(); paint();
    undone = null; toast.classList.remove('on');
  };

  // ---------- the boxes on the frozen frame ----------
  function paint() {
    draw.querySelectorAll('.rv-box').forEach(b => b.remove());
    const boxes = [];
    if (held) for (const n of notes) if (n.box && Math.abs(n.T - held.T) < 0.005 && !(draft && draft.editing === n.id)) boxes.push([n.box, numberOf(n), '']);
    if (draft && draft.box) boxes.push([draft.box, draft.editing ? numberOf(notes.find(n => n.id === draft.editing)) : '+', ' rv-pending']);
    if (extra && held) boxes.push([extra, '!', '']);
    if (dragBox && dragBox.x1 !== null) boxes.push([{ x: Math.min(dragBox.x0, dragBox.x1), y: Math.min(dragBox.y0, dragBox.y1), w: Math.abs(dragBox.x1 - dragBox.x0), h: Math.abs(dragBox.y1 - dragBox.y0) }, '+', ' rv-pending']);
    for (const [b, label, cls] of boxes) {
      const el = document.createElement('div'); el.className = 'rv-box' + cls;
      Object.assign(el.style, { left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });
      el.innerHTML = `<b>${label}</b>`; draw.appendChild(el);
    }
    // Looking at a note from the list: the main button takes you back to the live page.
    $('#rv-add').textContent = held && !draft ? 'Back to page' : 'Add note';
  }

  // ---------- sending ----------
  async function send() {
    const out = notes.filter(n => !n.sent); if (!out.length) return;
    const name = $('#rv-name').value.trim();
    const status = $('#rv-status');
    const say = (msg, cls = '') => { status.textContent = msg; status.className = 'status ' + cls; };
    if (!name) { say('Add your name first, so we know whose notes these are.', 'bad'); $('#rv-name').focus(); return; }
    if (!NOTES_URL) { say('Not linked to the notes Sheet yet. Your notes are kept here and can be sent once it is.', 'bad'); return; }
    const batch = uid();
    const body = JSON.stringify({ key: KEY, batch, reviewer: name, version: VERSION, test: TEST, page: location.origin + location.pathname,
      notes: out.map(n => ({ id: n.id, t: n.T, text: n.text, box: n.box, screen: n.screen,
        frame: Object.assign({}, n.frame, { created: n.created, look: document.documentElement.dataset.look, end: q.get('end') || 'logo' }) })) });
    $('#rv-send').disabled = true; say('Sending...');
    let ok = false;
    try {
      // Plain text body, no custom headers: a "simple" request the browser sends without asking first.
      const res = await fetch(NOTES_URL, { method: 'POST', body });
      const j = await res.json();
      ok = j.ok; if (!ok) say(`Not sent: ${j.error || 'the Sheet said no'}. Your notes are kept here.`, 'bad');
    } catch (_) {
      // The answer could not be read (a dropped connection or a browser rule): ask the Sheet whether this batch arrived.
      try { const j = await (await fetch(`${NOTES_URL}?batch=${encodeURIComponent(batch)}`)).json(); ok = j.count > 0; } catch (__) {}
      if (!ok) say('Not sent: no connection to the Sheet. Your notes are kept here; press Send again.', 'bad');
    }
    if (ok) {
      const when = new Date().toISOString();
      for (const n of out) n.sent = { at: when, batch };
      save(); list(); paint();
      say(`Sent ${out.length} note${out.length === 1 ? '' : 's'}. Thank you.`, 'good');
    } else $('#rv-send').disabled = false;
  }
  $('#rv-send').onclick = send;

  // ---------- controls ----------
  const nameEl = $('#rv-name');
  try { nameEl.value = localStorage.getItem(NAME) || ''; } catch (_) {}
  nameEl.addEventListener('input', () => { try { localStorage.setItem(NAME, nameEl.value.trim()); } catch (_) {} });
  $('#rv-add').onclick = () => held && !draft ? resume() : startDraft();
  $('#rv-list-btn').onclick = () => layout(!isOpen());
  // Exit: back to the clean page (the page's own Leave notes button returns here); unsent notes stay in this browser.
  $('#rv-exit').onclick = () => {
    if (draft && $('#rv-text').value.trim()) saveDraft(false);
    const q = new URLSearchParams(location.search); q.delete('review'); q.delete('at'); q.set('clean', '');
    location.href = location.pathname + '?' + q.toString().replace(/clean=(&|$)/, 'clean$1');
  };
  // Auto-scroll off is the real experience since 16 Dec; on brings back the old self-moving page to compare. A new key, so
  // a choice saved on the old page does not carry over. Remembered in this browser.
  let autoOn = (() => { try { return localStorage.getItem('msp-review-auto-2') === 'on'; } catch (_) { return false; } })();
  function paintAuto() {
    if (page()) page().auto = autoOn;
    bar.querySelectorAll('#rv-autoseg button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === 'on') === autoOn));
    $('#rv-autohint').textContent = autoOn
      ? 'On: the old version, where the page moved itself between its stops. Turn off to see it as visitors will.'
      : 'Off, as visitors will see it: the page moves only as you scroll, so you can stop on any frame.';
  }
  $('#rv-autoseg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    autoOn = b.dataset.v === 'on'; try { localStorage.setItem('msp-review-auto-2', autoOn ? 'on' : 'off'); } catch (_) {}
    paintAuto(); flashHint(5000);
  });
  let hintTimer = 0;
  function flashHint(ms) { autoBox.classList.add('on'); clearTimeout(hintTimer); hintTimer = setTimeout(() => autoBox.classList.remove('on'), ms); }
  // Back to the top: from a frozen frame too.
  // At the top the opening plays again.
  const goTop = () => {
    if (draft) $('#rv-cancel').click(); if (held) resume();
    page().auto = false;                       // no carry or glide may cut the trip up short
    scrollTo({ top: 0, behavior: 'smooth' });
    const t0 = performance.now();
    const wait = () => {
      if (scrollY < 1) { page().restart(); page().auto = autoOn; }
      else if (performance.now() - t0 < 6000) requestAnimationFrame(wait);
      else { scrollTo(0, 0); page().restart(); page().auto = autoOn; }   // a trip cut short still ends at the top
    };
    requestAnimationFrame(wait);
  };
  $('#rv-top').onclick = goTop; edgeTop.onclick = goTop;
  // Honeycomb or box (Matt asked to see the box): the page's own layout switch, so the timeline is replanned too.
  function layoutNow() { const b = document.querySelector('.seg[data-key="layout"] button[aria-pressed="true"]'); return b ? b.dataset.v : 'square'; }
  function setLayout(v) {
    const b = document.querySelector(`.seg[data-key="layout"] button[data-v="${v}"]`); if (!b) return;
    if (held && !draft) resume();
    b.click(); paintLayout();
  }
  function paintLayout() { const v = layoutNow(); bar.querySelectorAll('#rv-layout button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); }
  $('#rv-layout').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !draft) setLayout(b.dataset.v); });
  $('#rv-close').onclick = () => { if (draft) $('#rv-cancel').click(); layout(false); };
  addEventListener('keydown', e => { if (e.key === 'Escape' && draft && !(e.target.closest && e.target.closest('textarea'))) $('#rv-cancel').click(); });
  // Looking at a note from the list, scrolling plays on from that frame (the page keeps its normal scroll feel).
  // While a note is being written the frame stays frozen.
  const playOn = () => { if (held && !draft) resume(); };
  addEventListener('wheel', playOn, { passive: true });
  addEventListener('touchmove', e => { if (!panel.contains(e.target)) playOn(); }, { passive: true });
  addEventListener('resize', () => { if (isOpen()) layout(true); paint(); });

  // For Claude: put the page on a note's frame with its box, e.g. REVIEW.show({ frame, box }) from a Sheet row.
  window.REVIEW = {
    notes: () => notes,
    show(row) { extra = row.box || null; freeze(row.frame); }
  };

  const start = () => {
    if (!page()) return setTimeout(start, 60);
    layout(open); list(); paint(); paintLayout(); paintAuto(); flashHint(8000);
    // ?review&at=7.6 opens frozen on that moment (for checking a frame on a phone, or showing a note's moment).
    if (q.has('at')) setTimeout(() => freeze(page().frameAt(+q.get('at') || 0)), 3200);
  };
  start();
})();
