/* ---------- Tall and phone layouts ----------
   The window's width picks the layout, following Material Design's window size classes, so a phone, an upright tablet
   and a desktop window made narrow all get the same arrangement for the same width:
   - "wide": the side column at the right, as it always was.
   - "tall" (under 840 px wide, or upright and under 1200 px): Toolpath and Active modes side by side under the code,
     with the Timeline across the window below them. A click on a section's header folds it (a folded Toolpath or
     Active modes takes one line and leaves the whole width to the other); the folds are kept in settings.json.
   - "phone" (under 600 px): one view at a time, picked in a tab bar at the bottom (Code, Simulation with the toolpath
     and the timeline together, Modes); the menus are under ☰; a play strip keeps step and play in reach on the Code
     and Modes tabs; Beside stacks the subprogram under the program.
   css/layout.css does the arranging. This file picks the layout, redraws the views at their new sizes, and runs the
   ☰ menu, the tab bar and the play strip. It also sizes the panes: the bars between them drag (sizePanes, GRIPS). */
const LAYOUT_Q = {
  phone:matchMedia("(max-width: 599.98px)"),
  tall:matchMedia("(max-width: 839.98px), (orientation: portrait) and (max-width: 1199.98px)")
};
let phoneTab = "code";
const layoutNow = () => LAYOUT_Q.phone.matches ? "phone" : LAYOUT_Q.tall.matches ? "tall" : "wide";
function applyLayout(){
  const was = layout; layout = layoutNow();
  const app = $("app");
  app.classList.toggle("lay-tall", layout!=="wide");
  app.classList.toggle("lay-phone", layout==="phone");
  $("ptabs").hidden = $("pplay").hidden = layout!=="phone";
  if (layout!=="phone") closePhoneMenu();
  if (layout==="phone" && simX) setSimX(false);
  drawFolds(); setPhoneTab(phoneTab, true); sizePanes();
  if (was!==layout){ if (activeTab >= 0) drawViews(); }
}
LAYOUT_Q.phone.addEventListener("change", applyLayout);
LAYOUT_Q.tall.addEventListener("change", applyLayout);

/* Folding sections in the tall layout: the header of Toolpath, Timeline or Active modes folds it. */
const FOLDS = { toolpath:"simpanel", timeline:"tlpanel", modes:"modespanel" };
function drawFolds(){
  for (const [k, id] of Object.entries(FOLDS)) $(id).classList.toggle("folded", layout==="tall" && layoutFold.has(k));
  // Toolpath and Active modes share a row until one of them is folded (the expanded view's toolpath doesn't fold)
  $("main").classList.toggle("tstack", layout==="tall" && (layoutFold.has("modes") || (!simX && layoutFold.has("toolpath"))));
}
for (const [k, id] of Object.entries(FOLDS)){
  $(id).querySelector(".h").addEventListener("click", e => {
    if (layout!=="tall" || (simX && k==="toolpath") || e.target.closest("select,button")) return;
    layoutFold.has(k) ? layoutFold.delete(k) : layoutFold.add(k);
    drawFolds(); sizePanes(); saveViewPrefs();
    if (activeTab >= 0) drawViews();   // the toolpath's width changes when Active modes beside it folds
  });
}

/* Pane sizes. The bars between the panes (.grip) drag, move with the arrow keys and go back to the usual size on a
   double-click. paneSize keeps each size in px, and settings.json keeps paneSize ("view": { panes }):
   - side, simside: the side column's width, in the normal and the expanded view
   - tp: the toolpath's height in the side column
   - tall: the height of the panels under the code in the tall layout; the toolpath takes the room it gives
   - code: the height of the program lines in the expanded view
   - probs: the Problems panel's height
   A size too big for the window is cut down on the screen only, so it comes back when the window is bigger. */
const GRIPS = {
  "side-grip": { key:() => layout==="tall" ? "tall" : simX ? "simside" : "side", el:"side" },
  "tp-grip": { key:() => "tp", el:"v1", down:true },   // its pane is above it, so dragging down makes it bigger
  "code-grip": { key:() => "code", el:"edwrap" },
  "probs-grip": { key:() => "probs", el:"probs" }
};
const paneAcross = key => key==="side" || key==="simside";   // sized by its width, not its height
function paneFit(key, v){
  const W = $("app").clientWidth, H = $("main").clientHeight || $("app").clientHeight - 90;
  const [lo, hi] = paneAcross(key) ? [240, W - 340] : key==="tp" ? [80, H - 330] : key==="tall" ? [160, H - 140] : key==="code" ? [80, H - 200] : [60, ($("edwrap").clientHeight || H) - 100];
  return Math.round(Math.max(lo, Math.min(v, hi)));
}
function sizePanes(){
  const main = $("main").style, side = $("side"), v1 = $("v1"), px = key => paneSize[key] ? paneFit(key, paneSize[key]) : 0;
  const cols = layout==="wide" && px(simX ? "simside" : "side"), code = simX && px("code");
  main.gridTemplateColumns = cols ? `minmax(0,1fr) ${cols}px` : "";
  main.gridTemplateRows = !code ? "" : layout==="wide" ? `minmax(0,1fr) ${code}px` : `minmax(0,1fr) auto ${code}px auto auto`;
  const tall = layout==="tall" && !simX && !layoutFold.has("toolpath") && px("tall");
  side.classList.toggle("sized", !!tall); side.style.height = tall ? tall + "px" : "";
  if (paneSize.probs) $("probs").style.setProperty("--probs-h", paneSize.probs + "px"); else $("probs").style.removeProperty("--probs-h");
  $("side-grip").setAttribute("aria-orientation", layout==="wide" ? "vertical" : "horizontal");
  // The toolpath takes the size of its box in the expanded view and the tall and phone layouts. In the side column it
  // keeps its shape, 278 × 128 at the usual width and taller as the column gets wider, while there's room left for
  // Active modes, unless its height was set by dragging.
  if (simX || layout!=="wide") v1.removeAttribute("height");
  else {
    const w = (cols || 300) - 22, h = px("tp") || Math.round(Math.max(128, Math.min(w*128/278, $("app").clientHeight - 650)));
    v1.setAttribute("viewBox", `0 0 ${w} ${h}`); v1.setAttribute("height", h);
  }
}
let paneFrame = 0;
function redrawPanes(){   // once per frame, however fast the pointer moves
  paneFrame ||= requestAnimationFrame(() => { paneFrame = 0; sizePanes(); if (activeTab >= 0) drawViews(); });
}
function resetPanes(){ paneSize = {}; redrawPanes(); saveViewPrefs(); }
for (const [id, g] of Object.entries(GRIPS)){
  const grip = $(id), along = e => paneAcross(g.key()) ? e.clientX : e.clientY;
  const sizeNow = () => paneAcross(g.key()) ? $(g.el).offsetWidth : g.el==="v1" ? $("vbox").offsetHeight : $(g.el).offsetHeight;
  const set = v => {
    const key = g.key();
    if (key==="probs" && !probsOpen) toggleProblems(true);
    paneSize[key] = paneFit(key, v); redrawPanes();
  };
  let from = null;   // while dragging: where the pointer and the size started
  grip.addEventListener("mousedown", e => e.preventDefault());   // keeps the editor's focus
  grip.addEventListener("pointerdown", e => {
    if (e.button!==0) return;
    from = { at:along(e), size:sizeNow(), moved:false }; grip.setPointerCapture(e.pointerId); grip.classList.add("on");
  });
  grip.addEventListener("pointermove", e => {
    if (!from) return;
    const d = (g.down ? -1 : 1) * (from.at - along(e)) / (parseFloat(document.documentElement.style.zoom) || 1);
    if (!from.moved && Math.abs(d) < 3) return;   // a click or a double-click, not a drag
    from.moved = true; set(from.size + d);
  });
  const end = () => { if (from?.moved) saveViewPrefs(); from = null; grip.classList.remove("on"); };
  grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
  grip.addEventListener("dblclick", () => { delete paneSize[g.key()]; redrawPanes(); saveViewPrefs(); });
  grip.addEventListener("keydown", e => {
    const dir = { ArrowUp:1, ArrowLeft:1, ArrowDown:-1, ArrowRight:-1 }[e.key];
    if (!dir || e.ctrlKey || e.altKey || e.metaKey || /Left|Right/.test(e.key)!==paneAcross(g.key())) return;
    e.preventDefault(); e.stopPropagation(); set(sizeNow() + dir*(g.down ? -16 : 16)); saveViewPrefs();
  });
}
window.addEventListener("resize", redrawPanes);
// Active modes and Variables go side by side when their panel has the room, in every layout
new ResizeObserver(([e]) => e.target.classList.toggle("twocol", e.target.offsetWidth >= 480)).observe($("modespanel"));

/* The phone's tab bar: Code, Simulation (toolpath and timeline), Modes */
function setPhoneTab(t, quiet){
  phoneTab = t;
  const main = $("main");
  for (const k of ["code", "sim", "modes"]) main.classList.toggle("pt-" + k, layout==="phone" && t===k);
  $("ptabs").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.pt===t));
  $("pplay").classList.toggle("off", t==="sim");   // the Simulation tab has the toolpath's own play buttons
  if (!quiet && activeTab >= 0){
    if (t==="sim") drawViews();
    else if (t==="code") scrollToLn(ed.querySelector(`.ln[data-key="m${curLine}"]`));
  }
}
$("ptabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setPhoneTab(b.dataset.pt); });
$("pp-back").onclick = () => $("s-back").click();
$("pp-play").onclick = () => $("s-play").click();
$("pp-fwd").onclick = () => $("s-fwd").click();

/* The ☰ menu: the menu names, then a menu's items, then a submenu's, each with a way back. Taps, no hovering. */
const burger = document.createElement("span");
burger.className = "mburger"; burger.id = "mburger"; burger.textContent = "☰";
burger.setAttribute("role", "button"); burger.setAttribute("tabindex", "0"); burger.setAttribute("aria-label", "Menu");
menubar.prepend(burger);
let pmenuEl = null;
function closePhoneMenu(){ pmenuEl?.remove(); pmenuEl = null; burger.classList.remove("open"); }
// path: [] for the menu names, [name] for a menu, [name, p] for the submenu at p (as menuHTML numbers them)
function openPhoneMenu(path){
  closeMenu(); closePhoneMenu();
  const home = activeTab < 0, el = pmenuEl = document.createElement("div");
  el.className = "menu pmenu"; el.setAttribute("role", "menu"); burger.classList.add("open");
  const [m, p] = path;
  if (!m) el.innerHTML = Object.keys(MENUS).map(n => `<div class="it${home && !HOME_MENUS.includes(n) ? " dis" : ""}" data-m="${esc(n)}" role="menuitem"><span class="ck"></span><span>${esc(n)}</span><span class="sc">▸</span></div>`).join("");
  else {
    const list = MENUS[m], items = p==null ? list : itemAt(list, p).sub;
    el.innerHTML = `<div class="it pm-back" role="menuitem"><span class="ck">‹</span><span>${esc(p==null ? m : itemAt(list, p).label)}</span><span></span></div>`
      + menuHTML(items, home, p==null ? "" : p + ".");
    el.querySelectorAll(".submenu").forEach(s => s.remove());
  }
  el.addEventListener("click", e => {
    const it = e.target.closest(".it"); if (!it || it.classList.contains("dis")) return;
    if (it.classList.contains("pm-back")) return openPhoneMenu(p==null ? [] : p.includes(".") ? [m, p.slice(0, p.lastIndexOf("."))] : [m]);
    if (it.dataset.m) return openPhoneMenu([it.dataset.m]);
    if (it.classList.contains("sub")) return openPhoneMenu([m, it.dataset.p]);
    const item = itemAt(MENUS[m], it.dataset.p); closePhoneMenu(); item.fn();
  });
  el.addEventListener("mousedown", e => e.preventDefault());   // keeps the editor's focus, like the other menus
  menubar.appendChild(el);
}
burger.addEventListener("click", () => pmenuEl ? closePhoneMenu() : openPhoneMenu([]));
burger.addEventListener("keydown", e => { if (e.key==="Enter" || e.key===" "){ e.preventDefault(); burger.click(); } });
document.addEventListener("mousedown", e => { if (pmenuEl && !pmenuEl.contains(e.target) && !burger.contains(e.target)) closePhoneMenu(); });
document.addEventListener("keydown", e => { if (pmenuEl && e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); closePhoneMenu(); } }, true);

applyLayout();
