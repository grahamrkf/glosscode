// Checks of the UI's gloss and checks on a few controls that the sample programs don't cover, run with
//   node tests/test_ui.mjs
// (from the repo root; CI runs it next to the golden files check).
import { readFileSync } from "node:fs";
import { loadPage } from "./ui-page.mjs";

const A = loadPage();
let failed = 0;
const eq = (got, want, what) => {
  if (JSON.stringify(got)===JSON.stringify(want)) return;
  failed++; console.error(`FAIL ${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};

// The page's scripts share one global scope, so a name defined at the top of two files is a mistake: a second
// function of the same name silently replaces the first for every file. (Two consts of one name already fail to load.)
// What a file defines inside its own (() => { … })() is private to it and isn't counted.
{
  const files = [...readFileSync("src/ui/index.html", "utf8").matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  const where = new Map();
  for (const f of files){
    let inner = false;
    for (const line of readFileSync("src/ui/" + f, "utf8").split("\n")){
      if (/^\(\(\) => \{|^\(function/.test(line)) inner = true;
      else if (/^\}\)\(\);/.test(line)) inner = false;
      const m = !inner && line.match(/^(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/);
      if (!m) continue;
      if (where.has(m[1]) && where.get(m[1])!==f){ failed++; console.error(`FAIL ${m[1]} is defined at the top of both ${where.get(m[1])} and ${f}`); }
      else where.set(m[1], f);
    }
  }
  if (where.size < 300) { failed++; console.error(`FAIL only ${where.size} global names found: has the way the scripts are written changed?`); }
}

// The older Okuma lathe controls read Okuma's language: no G54 work offset, and G91 G50 Z-V1 is a zero shift.
let r = A.run("N10 G50 S2000\nN20 G00 X2. Z0.1\nN30 G91 G50 Z-V1\nN40 M30", "gen.lathe.okumau10l", "words");
eq(r.modes[1].wcs, null, "an OSP-U10L lathe has no G54 work offset");
eq(r.words[2], ["N30", "set.incr", "set.coords", "incz:-V1"], "G91 G50 Z-V1 on an OSP-U10L lathe");

// A router reads like its control's mill.
r = A.run("N10 G00 X2. Z0.1\nN20 M30", "gen.router.generic", "words");
eq(r.words[0][1], "run.rapid", "a generic router reads G00");

// On the OSP-E100L (and every Okuma lathe) G30 is a skip cycle, and M99 is tailstock thrust high.
r = A.run("N10 G30\nN20 M99", "gen.lathe.okumae100l", "words");
eq(r.words[0][1], "cycle.skip", "G30 is the skip cycle on an Okuma lathe");
eq(r.words[1][1], "machine.tailstock.thrust.high", "M99 is tailstock thrust high on an OSP-E100L");

// X1 with no decimal point is the least increment on a Haas, and is flagged.
r = A.run("N10 G20 G90\nN20 G00 X1 Y0.\nN30 M30", "gen.mill.haas", "words");
eq(r.words[1][2], "movx:0.0001", "X1 is 0.0001 in on a Haas");
eq(r.problems.map(p => p.id), ["missing-decimal"], "X1 is flagged");

// #72: a bolt circle ends back at its center, so the next G70 with no X Y is about the same center.
A.run("G20 G90\nT1 M06\nG00 X0 Y0 Z1.\nG81 Z-0.66 R0.1 L0 F26.\nG70 I0.5 J90. L2\nG70 I1. J90. L2\nG80\nM30", "gen.mill.haas");
let e = A.interpret();
eq(e.segs.filter(s => s.hole).map(s => [Math.round(s.a.x*1e4)/1e4 + 0, Math.round(s.a.y*1e4)/1e4 + 0]), [[0, 0.5], [0, -0.5], [0, 1], [0, -1]], "the second G70 is about the first one's center");

// Move times: feed per minute, a dwell (P without a decimal is milliseconds on Haas), rapids at 1000 in/min.
A.run("G20 G90 G94\nS1000 M03\nG00 X0 Y0 Z1.\nG01 Z0 F10.\nG01 X10. F20.\nG04 P2000\nG00 Z1.\nM30", "gen.mill.haas");
e = A.interpret();
eq(e.steps.map(s => Math.round(s.t*100)/100), [0, 0, 0, 6, 30, 2, 0.06, 0], "move and dwell times on a mill");
// G96 on a lathe: per rev × the speed worked out at the diameter, capped by G50 S.
A.run("G20\nG99\nG50 S1000\nG96 S500 M03\nG00 X1. Z0.1\nG01 Z-1.9 F0.01\nM30", "gen.lathe.haas");
e = A.interpret();
eq(Math.round(e.steps[5].t*100)/100, 12, "G96 at Ø1.0 is 1910 rpm, clamped to 1000: 2 in at 10 in/min");

// Call nesting: the Haas 1995 control allows 9 levels of M97/M98 and alarms (307) on the 10th.
const nest = n => { let t = "G20 G90\nG00 X0 Y0 Z1.\nM97 P1000\nM30\n"; for (let k = 0; k < n; k++) t += `N${1000 + k*10} G00 X${k + 1}.\n` + (k < n - 1 ? `M97 P${1010 + k*10}\n` : "") + "M99\n"; return t; };
A.run(nest(9), "gen.mill.haas1995"); eq(A.interpret().alarm, null, "9 levels run on a Haas 1995 control");
A.run(nest(10), "gen.mill.haas1995"); e = A.interpret();
eq([e.alarm?.code, e.steps[e.steps.length-1].alarm!=null], ["307 Subroutine nesting too deep", true], "the 10th level alarms on a Haas 1995 control");
// No limit in the manual (Haas NGC subprograms): followed 8 deep, with a note
A.run(nest(10), "gen.mill.haas"); e = A.interpret();
eq([e.alarm, e.notes.length], [null, 1], "no known limit: a note, no alarm");

// G47: J is the tool centre's path; the tool line's comment gives the tool's diameter for the edge around it.
A.run("G20 G90\nT8 M06 (1/16 BALL)\nG00 X0 Y0 Z1.\nG47 P0 X0 Y0 I0. J0.1 R0.05 Z-0.005 F15. E10. (AB)\nM30", "gen.mill.haas");
e = A.interpret();
eq([e.boxes[0].h, e.boxes[0].tool], [0.1, 0.0625], "a G47 box is J tall, with the 1/16 tool's edge");
// G47 is a cycle on Haas mills: its words have their own meanings, Z is a plunge at E (not a rapid), and it works on its own line only.
{
  const pg = l => `O1\nN5 G20 G90 G80 G40 G49\nN10 T12\nN15 M06\nN20 G00 G90 X-2.4 M03 S7500\nN30 Y-0.075\nN40 G43 Z2. M08 H12\n${l}\nN90 G00 M09\nN100 M30`;
  const good = "N50 G47 P0 X-2.4 Y-0.075 I0. Z-0.003 J0.12 R0.04 F17. E15. (PART NAME)\nN60 G47 P1 X1.8 Y-0.075 I0. Z-0.003 J0.12 R0.04 F17. E15. (#####)\nN80 G80";
  for (const m of ["haas_vf2", "gen.mill.haas", "gen.mill.haasclassic"]) eq(A.run(pg(good), m, "words").problems, [], `G47 lines are clean on ${m}`);
  eq(A.view[7].map(c => c.e), ["N50", "cycle.engrave", "mode:0", "movx:-2.4", "movy:-0.075", "angle:0.0", "movz:-0.003", "height:0.12", "rplane:0.04", "feed:17.0", "plungef:15.0", ""], "G47 words read with their engraving meanings");
  eq(A.run(pg("N50 G47 P0 X0. Y0. Z-0.003 J0.12 R0.04 F17. (AB)"), "haas_vf2").problems.map(p => p.id), ["cycle-missing-word"], "G47 with no E");
  eq(A.run(pg("G18\n" + good.split("\n")[0]), "haas_vf2").problems.map(p => p.id), ["cycle-wrong-plane"], "a mill engraves in G17 only");
  // Lathes: G17 (depth Z) or G19 (depth X), with E and F per minute even in G99
  const lt = (pl, l) => `O2\nG20 G40 G80\nT0101\n${pl} G99\nM133 P1500\nG00 X3. Z0.5\n${l}\nG18\nG00 Z1.\nM30`;
  const f17 = "G47 P0 X0.5 Y0. Z-0.005 R0.05 I0. J0.12 F15. E10. (AB)", f19 = "G47 P1 Y0. Z-0.5 X1.99 R2.1 I0. J0.12 F15. E10. (####)";
  for (const m of ["haas_st10", "gen.lathe.haas"]){
    eq(A.run(lt("G17", f17), m, "words").problems, [], `lathe G47 in G17 is clean on ${m}`);
    eq(A.view[6].slice(1, 11).map(c => c.e), ["mode:0", "movx:0.5", "movy:0.0", "movz:-0.005", "rplane:0.05", "angle:0.0", "height:0.12", "feed:15.0", "plungef:10.0", ""], "lathe G47 words");
    let e = A.interpret(), s = e.steps.find(s => s.li===6);
    eq([e.segs[s.s1-1].b.z, e.segs[s.s1-2].b.z, e.segs[s.s1-2].F], [0.05, -0.005, 10], "in G17 it plunges along Z at E and returns to R");
    eq(A.run(lt("G19", f19), m, "words").problems, [], `lathe G47 in G19 is clean on ${m}`);
    e = A.interpret(); s = e.steps.find(s => s.li===6);
    eq([e.segs[s.s1-1].b.x, e.segs[s.s1-2].b.x, e.segs[s.s1-2].b.z], [2.1, 1.99, -0.5], "in G19 it plunges along X");
    eq(A.run(lt("G18", f17), m).problems.map(p => p.id), ["cycle-wrong-plane"], "no G47 in G18 on a lathe");
  }
  eq(A.run(pg(good.split("\n")[0] + "\nN70 Z-0.5"), "haas_vf2").problems.map(p => [p.id, p.li]), [["rapid-below-zero", 8]], "after G47 a Z move is a G00 rapid again");
}
A.use("gen.mill.haas", "words");
eq(["(1/4 END MILL)", "(.0625 ENGRAVER)", "(10MM DRILL)", "(#2 CENTER DRILL)"].map(c => A.toolDiameter([c], "inch")?.toFixed(4) ?? null), ["0.2500", "0.0625", "0.3937", null], "tool diameters from comments");

// #117: an Okuma sequence name is N and up to four letters or digits (OSP-U10L manual, section 2-3). G85 N80 runs the contour
// at N80 just like G85 NA1, a missing one alarms, and names are read as characters (N0080 isn't N80).
{
  const lap = n => `N10 G50 S1800\nN20 G96 S500 M03\nN30 G00 X4.15 Z0.19\nN40 G85 ${n} D0.06 U0.01 W0.005 F0.011\nN50 G00 X20. Z20.\n${n==="NA1" ? "NA1" : "N80"} G82\nN90 G00 Z-0.03\nN100 G01 X3.9 F0.01\nN110 X0.2\nN120 G80\nN130 M30`;
  A.run(lap("NA1"), "gen.lathe.okumau10l"); const named = A.interpret();
  r = A.run(lap("N80"), "gen.lathe.okumau10l"); e = A.interpret();
  eq([e.alarm, e.segs.length > 5, e.segs.length], [null, true, named.segs.length], "G85 N80 cuts the same as G85 NA1");
  eq(r.problems.filter(p => p.sev==="error").map(p => p.id), [], "G85 N80 has no errors");
  r = A.run(lap("N80").replace("G85 N80", "G85 N81"), "gen.lathe.okumau10l"); e = A.interpret();
  eq([e.alarm?.lost, e.alarm?.li, r.problems.some(p => p.id==="missing-label" && p.li===3)], ["N81", 3, true], "G85 N81 with no N81 alarms");
  r = A.run(lap("N80").replace("G85 N80", "G85 N0080"), "gen.lathe.okumau10l"); e = A.interpret();
  eq(e.alarm?.lost, "N0080", "N0080 isn't N80 on an Okuma control");
  r = A.run("N10 GOTO NEND\nN20 G00 X1.\nNEND M30", "gen.lathe.okumau10l"); e = A.interpret();
  eq([e.alarm, e.steps.map(s => s.li)], [null, [0, 2]], "GOTO NEND jumps to the NEND line");
  eq([["NA1", "G82"], ["NEND", "M30"], ["N80", "G82"], ["G00"]].map(t => A.hasNcol(t)), [true, true, true, false], "Okuma names sit in the N column");
  r = A.run("N12345 G00 X1.\nNA1B G80\nM30", "gen.lathe.okumau10l");
  eq(r.problems.filter(p => p.id==="seq-name-format").map(p => p.li), [0], "N12345 is too long for an Okuma name; NA1B is fine");
  A.use("gen.lathe.haas", "words");
  eq(A.hasNcol(["NA1", "G82"]), false, "a Haas has no named lines");
  // Renumbering a selection fits it between its neighbours, and keeps the lines that are pointed to and Okuma names
  A.run("N10 G85 N80\nG00 X1.\nN15 X2.\nNA1 G82\nN80 G82\nX3.\nN20 M30", "gen.lathe.okumau10l");
  eq(A.renumberLines(1, 5).count, 3, "three lines renumbered");
  eq(A.doc.map(t => t[0]), ["N10", "N13", "N16", "NA1", "N80", "N19", "N20"], "fitted between N10 and N20 by 3, N80 and NA1 kept");
  A.run("N10 G00 X1.\nX2.\nX3.\nN11 X4.", "gen.mill.haas");
  eq(A.renumberLines(1, 2).bad, true, "no room for two numbers between N10 and N11");
}

// A block delete in front of the N number goes in the N column with it
A.run("/N50 M00\n/2N60 M01\n/ G00 X1.\nN70 X2.", "gen.mill.haas");
eq(A.doc.map(t => A.nCols(t)), [2, 2, 0, 1], "/N50 and /2N60 sit in the N column; / with no N stays in the code");

// The Renumber dialog's plan (js/renumber.js)
{
  const prog = "O1001\nN10 G20 G90\nN20 T1 M06\nN30 G00 X0. Y0.\n#100=1.\n(ROUGH)\nN40 M97 P1000\nN50 T2 M06\nN60 G81 X1. Z-0.1 R0.1 F5.\nN70 M30\nN1000 G01 X1. F20.\nN1010 Y1.\nN1020 M99";
  const base = { kind:"prog", mode:"start", start:10, inc:10, skip:true, number:"every", zeros:0, toolJump:0, calls:true, jumps:false, add:true, subs:{} };
  A.run(prog, "gen.mill.haas");
  let p = A.planRenumber({ ...base, toolJump:100 });
  eq(p.doc.map(t => t[0]).slice(1, 10), ["N10", "N100", "N110", "#100=1.", "(ROUGH)", "N120", "N200", "N210", "N220"], "a jump to the next 100 at each tool change; variable and comment lines skipped");
  eq([p.warn, p.bad], [[], null], "no overlaps");
  p = A.planRenumber({ ...base, subs:{ N1000:{ start:500, inc:5 } } });
  eq([p.doc[10][0], p.doc[11][0], p.doc[6].join(" ")], ["N500", "N505", "N40 M97 P500"], "the subprogram moves to N500 and the call follows it");
  p = A.planRenumber({ ...base, start:1000 });
  eq([p.bad, p.warn.length, p.dups.has(10)], [null, 1, true], "a main program that runs into the subprogram's numbers is a warning");
  p = A.planRenumber({ ...base, number:"tools", start:1, inc:1 });
  eq(p.doc.slice(1, 10).map(t => t[0]), ["G20", "N1", "G00", "#100=1.", "(ROUGH)", "M97", "N2", "G81", "M30"], "only tool changes numbered; the others lose theirs");
  p = A.planRenumber({ ...base, number:"none" });
  eq([p.doc[2][0], p.doc[10][0]], ["T1", "N1000"], "remove all keeps the subprogram's label");
  p = A.planRenumber({ ...base, zeros:4 });
  eq(p.doc[1][0], "N0010", "leading zeros");
  p = A.planRenumber({ ...base, start:99990 });
  eq(!!p.bad, true, "past N99999 can't be done");
  p = A.planRenumber({ ...base, mode:"fit" });
  eq([p.bad, p.doc[9][0]], [null, "N70"], "fit stays under the subprogram");
  A.run("N10 G00 X0.\nN20 #1=1\nN30 X1.\nN40 IF [#1 EQ 1] GOTO 30\nN50 M30", "gen.mill.haas");
  p = A.planRenumber({ ...base, jumps:true, start:100 });
  eq(p.doc.map(t => t.join(" ")), ["N100 G00 X0.", "#1=1", "N110 X1.", "N120 IF [#1 EQ 1] GOTO 110", "N130 M30"], "GOTO follows its line when asked; the skipped variable line loses its N");
  // A selection: fit between neighbours, or a start number that runs into another line's
  A.run("N10 G00 X0.\nX1.\nX2.\nN20 X3.\nN30 M30", "gen.mill.haas");
  p = A.planRenumber({ kind:"sel", a:1, b:2, mode:"fit", skip:true });
  eq([...p.newN.values()], [14, 18], "fit between N10 and N20");
  p = A.planRenumber({ kind:"sel", a:1, b:2, mode:"start", start:20, inc:10 });
  eq([p.warn.length, p.dups.has(3)], [1, true], "N20 and N30 are taken");
  // Skipped variable lines lose their old N, so it can't clash with the new numbers (on by default, can be turned off)
  A.run("N100 G00 X0.\nN230 #110=1\nN240 M97 P1000\nN270 #110=2\nN250 M97 P1000\nN310 #110=3\nN260 M97 P1000\nN326 #110=4\nN280 M30\nN1000 G01 X1. F20.\nN1010 M99", "gen.mill.haas");
  p = A.planRenumber({ ...base, start:10 });
  eq(p.doc.slice(0, 9).map(t => t.join(" ")), ["N10 G00 X0.", "#110=1", "N20 M97 P1000", "#110=2", "N30 M97 P1000", "#110=3", "N40 M97 P1000", "#110=4", "N50 M30"], "the #110= lines lose their N");
  eq([p.warn, p.bad, p.cleared.size], [[], null, 4], "no overlaps, four cleared");
  p = A.planRenumber({ ...base, start:200, inc:10, clear:false });
  eq([p.doc[1][0], p.warn.length], ["N230", 1], "with clear off they keep their numbers and clash");
  p = A.planRenumber({ kind:"sel", a:1, b:7, mode:"fit", skip:true });
  eq([p.warn, p.doc[1][0], p.doc[2][0], p.cleared.size], [[], "#110=1", "N110", 4], "a selection clears them too and fits in their old numbers' room");
  p = A.planRenumber({ kind:"sel", a:1, b:1, mode:"fit", skip:true });
  eq([p.bad, p.changed.size], [null, 1], "a selection of only a variable line just clears its N");
  // A selection can move called and jumped-to lines too, with the calls and jumps following them
  A.run("N10 M97 P35\nN20 G00 X0.\nN35 X1.\nN37 IF [#1 EQ 1] GOTO 35\nN40 M99\nN50 M30", "gen.mill.haas");
  p = A.planRenumber({ kind:"sel", a:1, b:3, mode:"start", start:100, inc:10, skip:true, calls:true, jumps:false });
  eq(p.doc[2][0], "N35", "called and jumped to, jumps off: kept");
  p = A.planRenumber({ kind:"sel", a:1, b:3, mode:"start", start:100, inc:10, skip:true, calls:true, jumps:true });
  eq(p.doc.slice(0, 4).map(t => t.join(" ")), ["N10 M97 P110", "N100 G00 X0.", "N110 X1.", "N120 IF [#1 EQ 1] GOTO 110"], "both on: the call and the GOTO follow N35 to N110");
  p = A.planRenumber({ kind:"sel", a:1, b:3, mode:"start", start:100, inc:10, skip:true, calls:false, jumps:true });
  eq(p.doc[2][0], "N35", "calls off: kept");
  // A lathe contour cycle's P and Q follow their lines (G71 P30 Q50, G70 P30 Q50), whatever the call and jump options
  A.run("N10 G00 X2. Z0.1\nN20 G71 P30 Q50 U0.02 W0.005 D0.05 F0.01\nN30 G00 X1.\nN40 G01 Z-1.\nN50 X2.\nN60 G70 P30 Q50\nN70 M30", "gen.lathe.haas");
  p = A.planRenumber({ ...base, start:100, calls:false, jumps:false });
  eq(p.doc.map(t => t.join(" ")).slice(1, 6), ["N110 G71 P120 Q140 U0.02 W0.005 D0.05 F0.01", "N120 G00 X1.", "N130 G01 Z-1.", "N140 X2.", "N150 G70 P120 Q140"], "G71 and G70 follow N30 and N50");
  p = A.planRenumber({ kind:"sel", a:2, b:4, mode:"start", start:300, inc:10, skip:true });
  eq([p.doc[1].join(" "), p.doc[5].join(" ")], ["N20 G71 P300 Q320 U0.02 W0.005 D0.05 F0.01", "N60 G70 P300 Q320"], "a selection moves them too");
  // Numbers that run into the lines after the selection: renumber those until there's room, or to the end
  A.run("N10 G00 X0.\nX1.\nX2.\nX3.\nN20 X4.\nN30 X5.\nN100 X6.\nN110 M30", "gen.mill.haas");
  const sel = { kind:"sel", a:1, b:3, mode:"start", start:15, inc:5, skip:true };
  p = A.planRenumber({ ...sel, after:"leave" });
  eq(p.warn.length, 1, "leave: N20 and N25 clash");
  p = A.planRenumber({ ...sel, after:"room" });
  eq([p.doc.map(t => t[0]), p.warn, p.pushed], [["N10", "N15", "N20", "N25", "N30", "N35", "N100", "N110"], [], 2], "room: N20 and N30 move on to N30 and N35, N100 stays");
  p = A.planRenumber({ ...sel, after:"end" });
  eq(p.doc.map(t => t[0]), ["N10", "N15", "N20", "N25", "N30", "N35", "N40", "N45"], "end: every line after is renumbered");
  p = A.planRenumber({ ...sel, start:11, inc:1, after:"room" });
  eq([p.pushed, p.doc[4][0]], [0, "N20"], "room with nothing in the way leaves the lines after alone");
  // A variable line that a GOTO points to keeps its number
  A.run("N10 G00 X0.\nN20 #1=1\nN30 X1.\nN40 IF [#1 EQ 1] GOTO 20\nN50 M30", "gen.mill.haas");
  p = A.planRenumber({ ...base, start:100 });
  eq(p.doc[1][0], "N20", "a line a jump points to keeps its N");
}

// Colours: none written as #rrggbb outside css/theme.css, and theme.css matches scripts/make-theme.mjs.
{
  const T = await import("../scripts/make-theme.mjs");
  const raw = [];
  for (const p of T.sources()){
    const kind = p.endsWith(".css") ? "css" : "js";
    readFileSync(p, "utf8").split("\n").forEach((l, i) => {
      if (kind==="js" && T.isCommentLine(l)) return;
      for (const m of l.matchAll(T.RAW[kind])) raw.push(`${p.replace(/.*src\/ui\//, "")}:${i + 1} ${m[0]}`);
    });
  }
  eq(raw, [], "no raw #rrggbb colours (run node scripts/make-theme.mjs --convert)");
  eq(readFileSync(new URL("../src/ui/css/theme.css", import.meta.url), "utf8")===T.themeCss(), true, "css/theme.css is up to date (run node scripts/make-theme.mjs)");
}

if (failed){ console.error(`test_ui: ${failed} failed`); process.exit(1); }
console.log("test_ui: all passed");
