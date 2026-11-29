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

// The Z timeline greys in the other passes of a slot cut in step-downs: the passes repeat every 4 steps (plunge, cut,
// retract, rapid back), from the first plunge to the last retract; the approach before and the moves after aren't in it.
A.run("G20 G90\nT1 M06\nG00 X0 Y0 Z1.\nZ0.1\nG01 Z-0.1 F10.\nX2. F20.\nZ0.1\nG00 X0\nG01 Z-0.2 F10.\nX2. F20.\nZ0.1\nG00 X0\nG01 Z-0.3 F10.\nX2. F20.\nZ0.1\nG00 X5.\nM30", "gen.mill.haas");
e = A.interpret();
eq(A.tlRepeats(e.steps, e.segs).map(r => r ? `${r.L}:${r.a}-${r.b}` : ""), ["", "", "", "", ...Array(11).fill("4:4-15"), "", ""], "step-down passes over one path");
// The same path at the same depth (a spring pass) isn't greyed in.
A.run("G20 G90\nG00 X0 Y0 Z0.1\nG01 Z-0.1 F10.\nX2.\nG00 Z0.1\nX0\nG01 Z-0.1\nX2.\nG00 Z0.1\nX0\nM30", "gen.mill.haas");
e = A.interpret();
eq(A.tlRepeats(e.steps, e.segs).some(r => r), false, "passes at one depth");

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
