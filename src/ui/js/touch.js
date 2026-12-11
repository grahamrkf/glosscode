/* ---------- Selecting lines on a touch screen ----------
   A long press on a line starts a selection of that line and shows a bar at the top with what can be done to it:
   Copy, Cut, Delete, and under ⋯ Paste, Duplicate, Renumber… and Select all. While it's on, a tap on another line
   moves the selection's far end there (like Shift+click), and the two handles on the first and last lines drag
   either end. ✕, Escape or the back gesture ends it. The same long press stands in for the right-click menu.
   The selection is the editor's own (selAnchor and curLine, js/editor-edit.js); touchSel lets one line count. */
const LONG_MS = 480, MOVE_PX = 10;
let tpress = null, tswallow = false, thandle = null, traf = 0;
const tselBar = document.createElement("div");
tselBar.className = "tselbar"; tselBar.id = "tselbar"; tselBar.hidden = true; tselBar.setAttribute("role", "toolbar"); tselBar.setAttribute("aria-label", "Selected lines");
tselBar.innerHTML = `<button data-a="end" aria-label="End the selection">✕</button><span class="tsc" id="tsel-n"></span>`
  + `<button data-a="copy">Copy</button><button data-a="cut">Cut</button><button data-a="del">Delete</button><button data-a="more" aria-haspopup="menu" aria-label="More">⋯</button>`;
$("app").appendChild(tselBar);
const handles = ["top", "bot"].map(k => { const h = document.createElement("div"); h.className = "tshandle " + k; h.dataset.end = k; h.hidden = true; $("edsplit").appendChild(h); return h; });

const lineAt = (x, y) => document.elementFromPoint(x, y)?.closest?.("#ed .ln[data-li]:not(.ins):not(.lib)");
function startTouchSel(li){
  if (editing && !commit()) return;
  touchSel = true; selAnchor = li; curLine = li;
  render(); tselBar.hidden = false; drawTouchSel();
  if (!history.state?.tsel) history.pushState({ tsel:1 }, "");
  navigator.vibrate?.(15);
  traf = requestAnimationFrame(placeHandles);
}
function endTouchSel(fromBack){
  if (!touchSel) return;
  touchSel = false; tselBar.hidden = true; handles.forEach(h => h.hidden = true); cancelAnimationFrame(traf);
  closePop();
  if (selAnchor===curLine) selAnchor = null;
  render();
  if (!fromBack && history.state?.tsel) history.back();
}
window.addEventListener("popstate", () => endTouchSel(true));
function drawTouchSel(){
  const r = selRange() || [curLine, curLine], n = r[1] - r[0] + 1;
  $("tsel-n").textContent = n===1 ? "1 line" : `${n} lines`;
}
// The handles follow the first and last selected lines as the editor scrolls
function placeHandles(){
  if (!touchSel) return;
  const r = selRange() || [curLine, curLine], box = $("edsplit").getBoundingClientRect(), edr = ed.getBoundingClientRect();
  const z = parseFloat(document.documentElement.style.zoom) || 1;
  handles.forEach((h, i) => {
    const ln = ed.querySelector(`.ln[data-key="m${r[i]}"]`), b = ln?.getBoundingClientRect();
    const y = b ? (i ? b.bottom : b.top) : null;
    h.hidden = y==null || y < edr.top - 2 || y > edr.bottom + 2;
    if (!h.hidden){ h.style.top = (y - box.top)/z + "px"; h.style.left = (b.left - box.left)/z + 14 + "px"; }
  });
  traf = requestAnimationFrame(placeHandles);
}
function setEnd(which, li){   // which: "top" or "bot"; the other end stays
  const r = selRange() || [curLine, curLine], other = which==="top" ? r[1] : r[0];
  selAnchor = other; curLine = Math.max(0, Math.min(li, doc.length-1));
  renderCursor(); drawTouchSel();
}

// Long press: a finger held still on a line
ed.addEventListener("pointerdown", e => {
  if (e.pointerType==="mouse" || e.target.closest(".xp,input,button")) return;
  const ln = e.target.closest(".ln[data-li]:not(.ins):not(.lib)"); if (!ln) return;
  tpress = { id:e.pointerId, x:e.clientX, y:e.clientY, li:+ln.dataset.li, t:setTimeout(() => {
    if (!tpress) return;
    tswallow = true;
    if (touchSel) setEnd(tpress.li >= Math.max(selAnchor, curLine) ? "bot" : "top", tpress.li);
    else startTouchSel(tpress.li);
    tpress = null;
  }, LONG_MS) };
}, true);
ed.addEventListener("pointermove", e => { if (tpress?.id===e.pointerId && Math.hypot(e.clientX - tpress.x, e.clientY - tpress.y) > MOVE_PX){ clearTimeout(tpress.t); tpress = null; } }, true);
const pressEnd = e => {
  if (tpress?.id!==e.pointerId) return;
  clearTimeout(tpress.t);
  // A tap while selecting moves the far end of the selection to the line tapped
  if (touchSel && e.type==="pointerup"){ tswallow = true; const r = selRange() || [curLine, curLine]; setEnd(tpress.li < r[0] ? "top" : tpress.li > r[1] ? "bot" : (curLine >= selAnchor ? "bot" : "top"), tpress.li); }
  tpress = null;
};
ed.addEventListener("pointerup", pressEnd, true);
ed.addEventListener("pointercancel", pressEnd, true);
// While selecting, and right after a long press, the taps don't reach the editor (no word opens for editing), and
// the browser's own long-press menu and text selection stay away.
for (const ev of ["mousedown", "mouseup", "click", "dblclick"]) document.addEventListener(ev, e => {
  if ((touchSel || tswallow) && ed.contains(e.target)){ e.preventDefault(); e.stopPropagation(); if (ev==="click") tswallow = false; }
}, true);
document.addEventListener("contextmenu", e => { if ((touchSel || tswallow) && ed.contains(e.target)){ e.preventDefault(); e.stopPropagation(); } }, true);
ed.addEventListener("touchend", () => setTimeout(() => { tswallow = false; }, 400));

// Dragging a handle moves that end
for (const h of handles){
  h.addEventListener("pointerdown", e => { e.preventDefault(); h.setPointerCapture(e.pointerId); thandle = h.dataset.end; });
  h.addEventListener("pointermove", e => {
    if (!thandle) return;
    const er = ed.getBoundingClientRect();
    if (e.clientY < er.top + 24) ed.scrollTop -= 12; else if (e.clientY > er.bottom - 24) ed.scrollTop += 12;   // scrolls at the edges
    const ln = lineAt(er.left + er.width/2, Math.max(er.top + 2, Math.min(e.clientY, er.bottom - 2)));
    if (!ln) return;
    const li = +ln.dataset.li, r = selRange() || [curLine, curLine];
    if (thandle==="top" && li > r[1]){ thandle = "bot"; } else if (thandle==="bot" && li < r[0]){ thandle = "top"; }
    setEnd(thandle, li);
  });
  const up = () => { thandle = null; };
  h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
}

// The bar's buttons
const TSEL_MORE = [
  { label:"Paste over the lines", fn:() => { pasteFromMenu(); endTouchSel(); } },
  { label:"Duplicate", fn:() => { duplicateLines(); endTouchSel(); } },
  { label:"Renumber…", fn:() => { openRenumber("sel"); endTouchSel(); } },
  { label:"Select all lines", fn:() => { selectAllLines(); drawTouchSel(); } }
];
tselBar.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const a = b.dataset.a;
  if (a==="end") endTouchSel();
  else if (a==="copy"){ copyFromMenu(false); endTouchSel(); }
  else if (a==="cut"){ copyFromMenu(true); endTouchSel(); }
  else if (a==="del"){ deleteLine(); endTouchSel(); }
  else if (a==="more") popMenu(b, SYNTAX==="klartext" ? TSEL_MORE.filter(it => it.label!=="Renumber…") : TSEL_MORE);
});
document.addEventListener("keydown", e => { if (touchSel && e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); endTouchSel(); } }, true);
