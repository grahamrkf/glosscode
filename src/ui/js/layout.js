/* ---------- Tall and phone layouts ----------
   The window's width picks the layout, following Material Design's window size classes, so a phone, an upright tablet
   and a desktop window made narrow all get the same arrangement for the same width:
   - "wide": the side column at the right, as it always was.
   - "tall" (under 840 px wide, or upright and under 1200 px): Toolpath and Timeline side by side under the code, with
     Active modes below them. A click on a section's header folds it; the folds are kept in settings.json.
   - "phone" (under 600 px): one view at a time, picked in a tab bar at the bottom (Code, Simulation with the toolpath
     and the timeline together, Modes); the menus are under ☰; a play strip keeps step and play in reach on the Code
     and Modes tabs; Beside stacks the subprogram under the program.
   css/layout.css does the arranging. This file picks the layout, redraws the views at their new sizes, and runs the
   ☰ menu, the tab bar and the play strip. */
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
  drawFolds(); setPhoneTab(phoneTab, true);
  if (was!==layout){ sizeV1(); if (activeTab >= 0) drawViews(); }
}
LAYOUT_Q.phone.addEventListener("change", applyLayout);
LAYOUT_Q.tall.addEventListener("change", applyLayout);

/* Folding sections in the tall layout: the header of Toolpath, Timeline or Active modes folds it. */
const FOLDS = { toolpath:"simpanel", timeline:"tlpanel", modes:"modespanel" };
function drawFolds(){
  for (const [k, id] of Object.entries(FOLDS)) $(id).classList.toggle("folded", layout==="tall" && layoutFold.has(k));
}
for (const [k, id] of Object.entries(FOLDS)){
  $(id).querySelector(".h").addEventListener("click", e => {
    if (layout!=="tall" || e.target.closest("select,button")) return;
    layoutFold.has(k) ? layoutFold.delete(k) : layoutFold.add(k);
    drawFolds(); saveViewPrefs();
    if (activeTab >= 0) drawViews();   // the timeline's width changes when the toolpath beside it folds
  });
}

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
