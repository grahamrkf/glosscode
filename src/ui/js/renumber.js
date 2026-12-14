/* ---------- Renumbering: right-click › Renumber… and Program › Renumber… ----------
   Both open the Renumber dialog (#rndlg). planRenumber works out the new N numbers on a copy of the program, with the
   problems they'd cause (two lines with one number, a number past the control's highest); the dialog shows that as a
   preview and applyPlan puts it in the program (one undo step).
   - Selected lines: fit them between the N numbers before and after (by 10 when there's room), or start at a number
     and count up by an increment. Lines that calls and jumps point to keep their numbers.
   - The whole program: the same, plus a jump to the next 100 or 1000 at each tool change, a start and increment for
     each subprogram in the file (the calls to it are changed to match), N on every line, only on tool changes or on
     none, leading zeros, and GOTO / IF jumps changed to match.
   Both can skip lines with no machine action (comments and variable settings), and take the N off the ones skipped
   (on by default) so their old numbers can't clash with the new ones. Klartext numbers its blocks 0, 1, 2 …,
   so Program › Renumber there numbers every block without the dialog (renumber() in js/editor-edit.js). */
(() => {
const dlg = $("rndlg"), body = $("rn-body");
const BD = /^\/\d?$/;
// A variable setting: #100=1, #[#1+1]=2, Okuma VC1=2 or V2 = V2+1
const isAssign = w => /^#[^=]*=/.test(w) || (isOkuma() && /^V[A-Z0-9[\]]*\s*=/.test(w));
// A line with no machine action: only its N, a block delete, comments, ";" and variable settings
const inactive = t => t.every(w => isSeqWord(w) || BD.test(w) || isComment(w) || w===";" || isAssign(w));
// A tool change: M06 (the control's tool change code) on a mill, a T word on a lathe
const isToolLine = t => mtype()==="lathe" ? t.some(w => /^T\d/.test(w)) : [].concat(DIALECT.toolChange ?? "M06").some(c => c && t.some(w => isCode(w, c)));
const numOf = w => /^N\d+:?$/.test(w || "") ? parseInt(w.slice(1)) : null;
const fmtN = (n, zeros, colon) => "N" + String(n).padStart(zeros || 0, "0") + (colon ? ":" : "");
const range = ns => ns.length ? (ns[0]===ns.at(-1) ? `N${ns[0]}` : `N${ns[0]} to N${ns.at(-1)}`) : "";

// The subprograms in this file that the program calls: { label, s, e, calls:[li], start, num } (num: N label's number)
function subprograms(){
  const out = new Map(), end = mainEnd();
  doc.forEach((t, li) => {
    const lb = callTarget(t); if (lb==null) return;
    const rg = subRange(lb); if (!rg || rg[0] <= end) return;
    if (!out.has(lb)) out.set(lb, { label:lb, s:rg[0], e:rg[1], calls:[], num:numOf(lb) });
    out.get(lb).calls.push(li);
  });
  return [...out.values()].sort((a, b) => a.s - b.s);
}
// A subprogram's first number: its label (N1000), or for a program block of its own (O1200) its first N number now
const subStart = sp => sp.num ?? (() => { for (let i = sp.s; i <= sp.e; i++){ const v = numOf(seqOf(doc[i])); if (v!=null) return v; } return N_STEP; })();
const lineName = li => { const w = seqOf(doc[li]); return w || "line " + (li + 1); };
const subTitle = sp => { const c = (doc[sp.s] || []).find(isComment); return c ? c.replace(/^\(|\)$/g, "").trim() : ""; };

/* The plan. o: { kind:"sel"|"prog", a, b (sel), mode:"fit"|"start", start, inc, skip, clear (skipped lines lose their N), number:"every"|"tools"|"none",
   zeros, toolJump, subs:{ label:{start, inc} }, calls, jumps, add }. Returns { doc, newN:Map(li → number),
   changed:Set, dups:Set, warn:[], bad, step, lo, hi, subs } without changing the program. */
function planRenumber(o){
  const copy = doc.map(t => t.slice()), refs = labelRefs(), max = maxN(), newN = new Map(), strip = new Set(), cleared = new Set();
  const subs = o.kind==="prog" ? subprograms() : [], callLabels = new Set(subs.filter(s => s.num!=null).map(s => s.label));
  const res = { doc:copy, newN, changed:new Set(), dups:new Set(), warn:[], bad:null, subs };
  // Which lines of a stretch get a number (todo), lose theirs (strip) or keep theirs
  const pick = (a, b, seg) => {
    const todo = [];
    for (let i = a; i <= b; i++){
      const t = copy[i]; if (!numberable(t)) continue;
      const w = t[nPos(t)], has = isSeqWord(w), key = has ? labelKey(w) : null;
      if (has && numOf(w)==null) continue;   // an Okuma name (NA1)
      if (key && refs.has(key)){
        // a called line moves when the calls follow it, a jumped-to line when the jumps do (a contour cycle's P and Q
        // always follow their lines)
        const r = refs.get(key), follow = (!r.calls.length || o.calls) && (!r.jumps.length || o.jumps);
        if (o.kind==="sel"){ if (follow) todo.push(i); continue; }
        if (seg?.sub && i===seg.sub.s && callLabels.has(key)){ if (o.calls) todo.push(i); continue; }
        if (!callLabels.has(key) && follow){ todo.push(i); continue; }
        continue;   // a line something points to keeps its number
      }
      const number = o.kind==="prog" ? o.number : "every";
      if (number==="none" || (number==="tools" && !seg?.sub && !isToolLine(t))){ if (has) strip.add(i); continue; }
      if (number==="every" && o.skip && inactive(t)){ if (has && o.clear!==false){ strip.add(i); cleared.add(i); } continue; }
      if (!has && o.add===false && !(number==="tools" && isToolLine(t))) continue;
      todo.push(i);
    }
    return todo;
  };
  // Numbers for a stretch: from start by inc, jumping to the next multiple of J at each tool change
  const count = (todo, start, inc, J) => {
    const out = []; let n = start, last = null;
    for (const i of todo){
      if (J && isToolLine(copy[i])) n = Math.max(n, Math.ceil((last==null ? start : last + 1) / J) * J);
      out.push(n); last = n; n += inc;
    }
    return out;
  };
  if (o.kind==="sel"){
    const todo = pick(o.a, o.b);
    if (!todo.length && !strip.size){ res.bad = "Nothing to renumber: these lines are comments, variable settings, or lines that other lines point to."; return res; }
    let ns;
    const f = fitNs(o.a, o.b, todo, strip); res.lo = f.lo; res.hi = f.hi; res.step = f.step;
    if (!todo.length) ns = [];
    else if (o.mode==="fit"){
      if (!f.ns){ res.bad = f.msg; return res; }
      ns = f.ns;
    } else ns = count(todo, o.start, o.inc, 0);
    todo.forEach((i, j) => newN.set(i, ns[j]));
    // Numbers that run into the lines after: carry on numbering them, until a line's number is past the last new one
    // ("room") or to the end of the program or subprogram the selection is in ("end")
    if (ns.length && (o.after==="room" || o.after==="end")){
      const end = o.b <= mainEnd() ? mainEnd() : (subprograms().find(sp => o.b >= sp.s && o.b <= sp.e)?.e ?? doc.length - 1);
      const had = new Set(strip), more = pick(o.b + 1, end), inc = o.mode==="start" ? o.inc : res.step || N_STEP;
      let n = ns.at(-1), stop = end + 1, take = [];
      for (const i of more){
        const now = numOf(seqOf(doc[i]));
        if (o.after==="room" && now!=null && now > n){ stop = i; break; }
        take.push(i); n += inc;
      }
      // "room" with nothing in the way changes nothing after the selection
      if (o.after==="room" && !take.some(i => numOf(seqOf(doc[i]))!=null)){ take = []; stop = o.b + 1; }
      for (const i of [...strip]) if (!had.has(i) && i >= stop){ strip.delete(i); cleared.delete(i); }
      take.forEach((i, j) => newN.set(i, ns.at(-1) + inc * (j + 1)));
      res.pushed = take.length;
    }
  } else {
    // Subprograms first: the main program's fit has to stay under the lowest one
    const plans = subs.map(sp => {
      const so = o.subs?.[sp.label] || {}, fixed = sp.num!=null && !o.calls ? sp.num : null;
      const start = fixed ?? (so.start ?? subStart(sp)), inc = so.inc ?? N_STEP;
      const todo = pick(sp.s, sp.e, { sub:sp });
      // without "change the calls", the first line keeps its label and the rest count on from it
      const ns = count(todo.filter(i => !(fixed!=null && i===sp.s)), fixed!=null ? fixed + inc : start, inc, 0);
      todo.filter(i => !(fixed!=null && i===sp.s)).forEach((i, j) => newN.set(i, ns[j]));
      sp.result = ns.length ? [fixed ?? ns[0], ns.at(-1)] : fixed!=null ? [fixed, fixed] : null;
      return sp;
    });
    const todo = pick(0, mainEnd());
    const J = o.number==="every" ? o.toolJump : 0;
    let ns;
    if (o.mode==="fit"){
      const hi = Math.min(max + 1, ...plans.filter(p => p.result && p.num!=null).map(p => p.result[0]));   // a program block of its own (O1200) has its own numbers
      res.hi = hi;
      for (const st of [N_STEP, 5, 2, 1]){
        for (const j of J ? [J, 0] : [0]){ const t = count(todo, st, st, j); if (!t.length || t.at(-1) < hi){ ns = t; res.step = st; res.jumped = !!j; break; } }
        if (ns) break;
      }
      if (!ns){ res.bad = `No room for ${todo.length} N numbers under ${hi <= max ? "N" + hi : "the highest number"}. Start at a number and increment instead.`; return res; }
    } else ns = count(todo, o.start, o.inc, J);
    todo.forEach((i, j) => newN.set(i, ns[j]));
    res.mainEnd = ns.at(-1);
  }
  // Put the numbers in, remembering what the old ones become, for the calls and jumps that point to them
  const moved = new Map();
  for (const [i, n] of newN){
    const t = copy[i], p = nPos(t), old = t[p], w = fmtN(n, o.zeros, /:$/.test(old || ""));
    if (isSeqWord(old)){ if (old!==w){ moved.set(labelKey(old), w); res.changed.add(i); } t[p] = w; }
    else { t.splice(p, 0, w); res.changed.add(i); }
    if (n > max) res.bad = `N${n} is past the highest N number this control takes (N${max}).`;
    if (isOkuma() && w.length > 5) res.bad = `${w} is too long: Okuma sequence names are up to four characters after the N.`;
  }
  for (const i of strip){ const t = copy[i]; t.splice(nPos(t), 1); res.changed.add(i); }
  res.cleared = cleared;
  // The calls (M97 P1000), contour cycles (G71 P30 Q50) and, when asked, GOTO and IF jumps follow the lines they point to
  if (moved.size) copy.forEach((t, li) => {
    for (const r of cycleLabelWords(t)){ const m = moved.get(labelKey("N" + r.n)); if (m){ t[r.k] = t[r.k][0] + numOf(m); res.changed.add(li); } }
    const lb = callTarget(doc[li]);
    if (lb!=null && moved.has(lb) && o.calls){
      const k = t.findIndex(w => /^P\d/.test(w)); if (k >= 0){ t[k] = "P" + numOf(moved.get(lb)); res.changed.add(li); }
    }
    if (!o.jumps) return;
    t.forEach((w, k) => {
      let m;
      if (k > nPos(t) && refN(t, k) && moved.has(labelKey(w))){ t[k] = moved.get(labelKey(w)).replace(/:$/, ""); res.changed.add(li); }
      else if ((m = /^((?:IF\s*\[.*\]\s*)?GOTO\s*)(\d+)$/.exec(w)) && moved.has("N" + parseInt(m[2]))){ t[k] = m[1] + numOf(moved.get("N" + parseInt(m[2]))); res.changed.add(li); }
      else if ((m = /^(IF\s*\[.*\]\s*)(N[A-Z0-9]+)$/.exec(w)) && moved.has(labelKey(m[2]))){ t[k] = m[1] + moved.get(labelKey(m[2])).replace(/:$/, ""); res.changed.add(li); }
    });
  });
  // Two lines with one number: the control finds the first, so calls and jumps could go to the wrong line
  // (a program block of its own, like Okuma's O1200 called by CALL O1200, numbers its lines apart from the rest)
  const own = (subs.length ? subs : subprograms()).filter(sp => sp.num==null), block = li => own.find(sp => li >= sp.s && li <= sp.e)?.label || "";
  const seen = new Map();
  copy.forEach((t, li) => { const w = seqOf(t); if (w && numOf(w)!=null) { const k = block(li) + "|" + labelKey(w); if (!seen.has(k)) seen.set(k, []); seen.get(k).push(li); } });
  const clash = [], whose = new Set();
  for (const [k, lis] of seen) if (lis.length > 1 && lis.some(i => newN.has(i))){
    clash.push(parseInt(k.split("|")[1].slice(1))); lis.forEach(i => res.dups.add(i));
    lis.filter(i => !newN.has(i) || o.kind==="prog").forEach(i => {
      const sp = (subs.length ? subs : subprograms()).find(s => i >= s.s && i <= s.e);
      whose.add(sp ? `the subprogram ${sp.label}${subTitle(sp) ? " (" + subTitle(sp) + ")" : ""}${sp.calls.length ? " that " + sp.calls.map(c => lineName(c)).join(" and ") + " call" + (sp.calls.length > 1 ? "" : "s") : ""}` : o.kind==="sel" ? `line ${i + 1}` : "the main program");
    });
  }
  if (clash.length){
    clash.sort((a, b) => a - b);
    res.warn.push(`${range(clash)} ${clash.length > 1 ? "are" : "is"} already used by ${[...whose].join(", ")}. With two lines numbered the same, calls and jumps could go to the wrong line.`);
  }
  return res;
}

// The Renumber dialog
let ctx = null;   // { kind, a, b }
let PREFS = { mode:"fit", start:10, inc:10, skip:true, clear:true, after:"room", number:"every", zeros:0, toolJump:0, calls:true, jumps:false, add:true };
window.loadRenumberPrefs = p => { if (p && typeof p==="object") PREFS = { ...PREFS, ...p }; };
const savePrefs = () => window.saveRenumberPrefs?.({ ...PREFS, start:undefined, inc:undefined, mode:undefined });
const val = id => $(id)?.value.trim();
const int = (id, d) => { const v = parseInt(val(id), 10); return isFinite(v) && v >= 0 ? v : d; };
function readOpts(){
  const o = { kind:ctx.kind, a:ctx.a, b:ctx.b, mode:$("rn-fit").checked ? "fit" : "start", start:int("rn-start", 10), inc:Math.max(1, int("rn-inc", 10)),
    skip:$("rn-skip").checked, clear:$("rn-clear").checked, add:true, calls:$("rn-calls")?.checked ?? true, jumps:$("rn-jumps")?.checked ?? false, after:val("rn-after") || "leave", number:"every", zeros:0, toolJump:0 };
  if (ctx.kind==="prog"){
    Object.assign(o, { number:val("rn-number"), zeros:$("rn-zeros").checked ? int("rn-digits", 4) : 0, toolJump:$("rn-tj").checked ? int("rn-tjv", 100) : 0,
      calls:$("rn-calls")?.checked ?? true, jumps:$("rn-jumps").checked, add:$("rn-add").checked, subs:{} });
    body.querySelectorAll("tr[data-sub]").forEach(tr => { o.subs[tr.dataset.sub] = { start:int("rn-ss-" + tr.dataset.i, null), inc:Math.max(1, int("rn-si-" + tr.dataset.i, N_STEP)) }; });
  }
  return o;
}
function preview(p){
  if (ctx.kind==="sel"){
    const rows = [...p.newN.keys(), ...p.cleared].sort((a, b) => a - b);
    return `<table class="rnprev"><thead><tr><th>Line</th><th>Now</th><th>New</th><th>Code</th></tr></thead><tbody>`
      + rows.slice(0, 200).map(i => { const t = p.doc[i], nc = nCols(t);
        return `<tr class="${p.dups.has(i) ? "ov" : ""}"><td class="ui">${i + 1}</td><td class="old">${esc(seqOf(doc[i]) || "–")}</td><td class="res">${esc(t.slice(0, nc).join("")) || "–"}</td><td>${esc(codeText(t.slice(nc)))}</td></tr>`; }).join("")
      + `</tbody></table>${rows.length > 200 ? `<div class="rsub">and ${rows.length - 200} more</div>` : ""}`;
  }
  const subOf = i => p.subs.some(s => i >= s.s && i <= s.e);
  return p.doc.slice(0, 1500).map((t, i) => {
    const c = p.dups.has(i) ? "ov" : !t.length || !seqOf(t) ? "dim2" : isToolLine(t) ? "tc" : subOf(i) ? "sb" : "";
    return `<div class="${c}">${esc(codeText(t)) || "&nbsp;"}</div>`;
  }).join("") + (p.doc.length > 1500 ? `<div class="dim2">…</div>` : "");
}
function update(){
  const p = ctx.plan = planRenumber(readOpts());
  if (ctx.kind==="sel"){
    $("rn-fitl").textContent = `Fit between ${p.lo ? "N" + p.lo : "the start"} and ${p.hi!=null && p.hi <= maxN() ? "N" + p.hi : "the end"}`;
    $("rn-fith").textContent = p.step ? `Spreads the lines evenly in the gap: by ${p.step} here.` : "Spreads the lines evenly in the gap.";
  } else {
    const lo = p.subs.filter(s => s.result && s.num!=null).map(s => s.result[0]);
    $("rn-fitl").textContent = lo.length ? `Fit below the first subprogram (under N${Math.min(...lo)})` : "Fit (by 10 when there's room)";
    p.subs.forEach((s, i) => { const r = $("rn-sr-" + i); if (r) r.textContent = s.result ? range(s.result[0]===s.result[1] ? [s.result[0]] : s.result).replace(" to ", "–") : "–"; });
    $("rn-tj").disabled = $("rn-tjv").disabled = val("rn-number")!=="every";
  }
  $("rn-clear").disabled = !$("rn-skip").checked || (ctx.kind==="prog" && val("rn-number")!=="every");
  const st = $("rn-state");
  if (p.bad){ st.className = "warn"; st.textContent = "⚠ " + p.bad; }
  else if (p.warn.length){ st.className = "warn"; st.innerHTML = p.warn.map(w => "⚠ " + esc(w)).join("<br>"); }
  else {
    st.className = "ok";
    const lo = ctx.kind==="prog" ? p.subs.filter(s => s.result && s.num!=null).map(s => s.result[0]) : [];
    st.textContent = "✓ No numbers overlap." + (p.pushed ? ` ${p.pushed===1 ? "The line" : "The " + p.pushed + " lines"} after the selection ${p.pushed===1 ? "is" : "are"} renumbered too.` : "") + (ctx.kind==="prog" && p.mainEnd!=null && lo.length ? ` The main program ends at N${p.mainEnd}, below the subprogram at N${Math.min(...lo)}.` : "")
      + (p.jumped===false && $("rn-tj")?.checked && $("rn-fit").checked ? " There's no room for the tool change jumps, so they're left out." : "");
  }
  $("rn-prev").innerHTML = p.bad && !p.newN.size ? "" : preview(p);
  $("rn-ok").disabled = !!p.bad;
}
const chk = (id, on, label) => `<label><input type="checkbox" id="${id}"${on ? " checked" : ""}> ${label}</label>`;
function openRenumber(kind){
  if (editing && !commit()) return;
  if (activeTab < 0) return;
  if (SYNTAX==="klartext"){ if (kind==="prog") renumber(); else setMsg("Klartext blocks are numbered in order from 0. Use Program › Renumber.", true); return; }
  closeCtx?.();
  const r = selRange() || [curLine, curLine];
  ctx = { kind, a:r[0], b:r[1] };
  const n = r[1] - r[0] + 1, fit = PREFS.mode!=="start" || kind==="sel";
  const nums = `<label><input type="radio" name="rn-m" id="rn-fit"${fit ? " checked" : ""}> <span id="rn-fitl">Fit</span></label>`
    + `<div class="hint" id="rn-fith"></div>`
    + `<label><input type="radio" name="rn-m" id="rn-st"${fit ? "" : " checked"}> Start at <input type="text" id="rn-start" value="${kind==="sel" ? (() => { for (let i = r[0] - 1; i >= 0; i--){ const v = numOf(seqOf(doc[i])); if (v!=null) return v + N_STEP; } return N_STEP; })() : PREFS.start ?? 10}" inputmode="numeric"> Increment <input type="text" id="rn-inc" value="${PREFS.inc ?? N_STEP}" inputmode="numeric"></label>`;
  const skip = chk("rn-skip", PREFS.skip, "Skip lines with no machine action (comments, variable settings)")
    + `<label class="sub">${chk("rn-clear", PREFS.clear, "Take the N number off the lines skipped").replace(/^<label>|<\/label>$/g, "")}</label>`;
  if (kind==="sel"){
    $("rn-title").textContent = `Renumber ${n===1 ? "1 line" : n + " lines"}`;
    dlg.querySelector(".rnd").classList.remove("rnd2");
    const sa = seqOf(doc[r[0]]), sb = seqOf(doc[r[1]]);
    body.innerHTML = `<div class="rsub">Lines ${r[0] + 1}${n > 1 ? " to " + (r[1] + 1) : ""}${sa && sb ? ` (${sa}${n > 1 ? " to " + sb : ""})` : ""}.</div>`
      + `<fieldset><legend>Numbers</legend>${nums}</fieldset>${skip}`
      + chk("rn-calls", PREFS.calls, "Renumber lines that are called, and change the calls to match (M97 P)")
      + chk("rn-jumps", PREFS.jumps, "Renumber lines that GOTO and IF jump to, and change the jumps to match")
      + `<label>If the numbers run into the lines after <select id="rn-after"><option value="leave">leave those lines as they are</option><option value="room">renumber them until there's room</option><option value="end">renumber them to the end</option></select></label>`
      + `<div id="rn-state"></div><div id="rn-prev" class="rnsel"></div>`;
    $("rn-note").textContent = isOkuma() ? "Okuma names (NA1) keep their names. Ctrl+Z undoes it." : "Ctrl+Z undoes it.";
    $("rn-after").value = PREFS.after || "room";
  } else {
    $("rn-title").textContent = "Renumber program";
    dlg.querySelector(".rnd").classList.add("rnd2");
    const subs = subprograms(), end = mainEnd();
    const subRows = subs.map((s, i) => `<tr data-sub="${esc(s.label)}" data-i="${i}"><td>${esc(s.label)} <span class="old">${esc(subTitle(s) ? "(" + subTitle(s) + ")" : "")}</span></td>`
      + `<td class="ui">${esc(s.calls.slice(0, 3).map(lineName).join(", "))}${s.calls.length > 3 ? " …" : ""}</td><td class="ui">${s.e - s.s + 1}</td>`
      + `<td><input type="text" id="rn-ss-${i}" value="${subStart(s)}" inputmode="numeric"></td><td><input type="text" id="rn-si-${i}" value="${N_STEP}" inputmode="numeric"></td><td id="rn-sr-${i}"></td></tr>`).join("");
    const nCall = subs.find(s => s.num!=null);
    body.innerHTML = `<div class="cols"><div class="opts">`
      + `<fieldset><legend>Main program (lines 1 to ${end + 1})</legend>${nums}`
      + `<label><input type="checkbox" id="rn-tj"${PREFS.toolJump ? " checked" : ""}> At each tool change, jump to the next <select id="rn-tjv"><option${PREFS.toolJump!==1000 ? " selected" : ""}>100</option><option${PREFS.toolJump===1000 ? " selected" : ""}>1000</option></select></label></fieldset>`
      + (subs.length ? `<fieldset><legend>Subprograms</legend><table class="rnsubs"><thead><tr><th>Subprogram</th><th>Called by</th><th>Lines</th><th>Start</th><th>Incr.</th><th>Result</th></tr></thead><tbody>${subRows}</tbody></table>`
        + (nCall ? chk("rn-calls", PREFS.calls, `Change the calls to match (${esc(doc[nCall.calls[0]].find(w => isCode(w, "M97")) || "M97")} ${esc(doc[nCall.calls[0]].find(w => /^P\d/.test(w)) || "")})`) : "")
        + `<div class="hint flat">Subprograms in other files and the library aren't renumbered.</div></fieldset>` : "")
      + skip + chk("rn-add", PREFS.add, "Give lines with no N number one")
      + `<label>Number <select id="rn-number"><option value="every">Every line</option><option value="tools">Only tool changes</option><option value="none">Remove all N numbers</option></select></label>`
      + `<div class="hint flat">Only tool changes gives each tool change an N number to restart from; Remove all takes them off (lines that calls and jumps point to keep theirs).</div>`
      + `<label><input type="checkbox" id="rn-zeros"${PREFS.zeros ? " checked" : ""}> Leading zeros, <select id="rn-digits"><option${PREFS.zeros!==5 ? " selected" : ""}>4</option><option${PREFS.zeros===5 ? " selected" : ""}>5</option></select> digits (N0010)</label>`
      + chk("rn-jumps", PREFS.jumps, "Change GOTO and IF jumps to match too (otherwise those lines keep their numbers)")
      + `<div id="rn-state"></div></div><div><div class="phead">Preview</div><div class="prev" id="rn-prev"></div></div></div>`;
    $("rn-number").value = PREFS.number || "every";
    $("rn-note").textContent = isOkuma() ? "Okuma names (NA1) keep their names. Ctrl+Z undoes it." : "Ctrl+Z undoes it.";
  }
  update();
  showDialog(dlg, $("rn-ok"));
}
function applyRenumber(){
  const p = ctx?.plan; if (!p || p.bad) return;
  const o = readOpts();
  PREFS = { ...PREFS, skip:o.skip, clear:o.clear, calls:o.calls, jumps:o.jumps, ...(ctx.kind==="sel" ? { after:o.after } : {}), ...(ctx.kind==="prog" ? { mode:o.mode, start:o.start, inc:o.inc, number:o.number, zeros:o.zeros, toolJump:o.toolJump, add:o.add } : {}) };
  savePrefs();
  hideDialog(dlg);
  if (!p.changed.size){ setMsg("The numbers are already like that."); return; }
  pushUndo();
  p.doc.forEach((t, i) => { if (p.changed.has(i)) doc[i] = t; });
  translateAll(); render();
  const ns = [...p.newN.values()].sort((a, b) => a - b);
  const nc = p.cleared?.size || 0;
  setMsg(`Renumbered ${p.newN.size} line${p.newN.size===1 ? "" : "s"}${ns.length ? ", " + range(ns) : ""}${nc ? `, and took the N off ${nc} skipped line${nc===1 ? "" : "s"}` : ""}.${p.warn.length ? " Some numbers are on two lines: see the warning in Problems." : ""} Ctrl+Z undoes it.`);
}
body.addEventListener("input", update);
body.addEventListener("change", update);
body.addEventListener("focusin", e => { if (e.target.id==="rn-start" || e.target.id==="rn-inc"){ $("rn-st").checked = true; update(); } });
$("rn-ok").addEventListener("click", applyRenumber);
$("rn-cancel").addEventListener("click", () => hideDialog(dlg));
$("rn-x").addEventListener("click", () => hideDialog(dlg));
dlg.addEventListener("mousedown", e => { if (e.target===dlg) hideDialog(dlg); });
dialogKeys(dlg, () => hideDialog(dlg), e => { if (e.key==="Enter" && e.target.tagName!=="SELECT" && !$("rn-ok").disabled){ e.preventDefault(); applyRenumber(); } });
window.openRenumber = openRenumber;
window.planRenumber = planRenumber;
})();
