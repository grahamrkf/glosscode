# File type icons

Windows shows these for files whose default program is GlossCode. Each is a page with a folded corner: thin amber gloss lines above thick navy code lines, the way the editor shows a program, and a tag with the extension in the colour of its control family. An extension can't tell a mill program from a lathe one, so the colour goes by family.

| Icon | Extensions | Colour | Resource id |
| --- | --- | --- | --- |
| `nc.ico`, `tap.ico`, `ngc.ico`, `eia.ico` | .nc, .tap, .ngc, .eia | navy `#1d4f8f` (used by many controls) | 40001-40004 |
| `min.ico`, `ssb.ico`, `sdf.ico` | Okuma .min, .ssb, .sdf | orange `#e07b12` | 40005-40007 |
| `mpf.ico`, `spf.ico` | Siemens .mpf, .spf | teal `#138078` | 40008-40009 |
| `h.ico` | Heidenhain .h | purple `#7a4fa8` | 40010 |
| `cnc.ico` | .cnc, .gcode and any other extension opened with GlossCode | grey `#55606e` | 40011 |

Each `.ico` holds 16, 20, 24, 32, 40, 48, 64 and 256 px. The small sizes are drawn simpler: up to 40 px the tag fills the bottom of the page and the logo is left off, and up to 20 px there's no room for letters, so only the colour is left. `*-256.png` are the large size, for docs.

`GlossCode.exe` carries the icons as resources (`src/app/glosscode.rc.in`), and the installer points each file type at `GlossCode.exe,-<id>` (`packaging/windows/glosscode.iss`). The ids are above the program icon's 32512 because Explorer shows an .exe's lowest-numbered icon as its own; never renumber them.

To change the icons or add a file type, edit `scripts/make-file-icons.mjs` and run it (needs Playwright with Chromium):

    node scripts/make-file-icons.mjs

A new file type also needs a line in `src/app/glosscode.rc.in` and a task plus registry lines in `packaging/windows/glosscode.iss`.
