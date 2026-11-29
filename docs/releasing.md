# Releasing

How GlossCode versions are numbered, what each release contains, and how the app finds updates.

## Version number

The version lives in one place: the [`VERSION`](../VERSION) file at the repository root, in `MAJOR.MINOR.PATCH` form (`0.1.0`). A pre-release adds a suffix (`0.2.0-beta.1`).

- The build compiles it into the program, where Help › About shows it and the update check compares against it.
- `node scripts/make-ui-data.mjs` copies it into `src/ui/data.js` for the About window.
- Each release is a Git tag named `v` plus the version (`v0.1.0`), and a GitHub Release made from that tag.

While the version starts with `0.`, file formats (machine definitions, library files, settings) may still change between releases.

## Release files

Every release has the same files, so the update check can pick the right one by its name.

| File | What it is |
|---|---|
| `GlossCode-<version>-windows-x64-setup.exe` | Windows installer. Installs for the current user without administrator rights, adds a Start menu entry and an uninstaller. |
| `GlossCode-<version>-windows-x64-portable.zip` | Windows portable copy: `GlossCode.exe` plus an empty `portable` file, so settings stay in `GlossCode-data` beside it. |
| `GlossCode-<version>-linux-amd64.deb` | Debian and Ubuntu package. Depends on the distribution's GTK 3 and WebKitGTK packages. |
| `GlossCode-<version>-linux-x86_64.rpm` | Fedora and openSUSE package, with the same dependencies. |
| `GlossCode-<version>-linux-x86_64-portable.tar.gz` | Linux portable copy, same layout as the Windows zip. Needs GTK 3 and WebKitGTK installed. |
| `GlossCode-<version>-examples.zip` | Sample programs for Haas, Fanuc and Okuma mills and lathes (`examples/`) and example subprogram library files (`docs/subprogram-library/examples/`). They aren't part of the program, so they're a download of their own; the home page links to them. |
| `GlossCode-<version>-web.zip` | The web app, to run on your own web server: unzip it into any folder served over HTTPS (`packaging/web-readme.txt` is its README). The same app is on the website at `/glosscode/app/`. |
| `SHA256SUMS.txt` | SHA-256 checksum of every file above. |

The release notes are the release's description on GitHub, and the About window shows them.

## Checking for updates

Help › About GlossCode has a **Check for updates** button, and a setting (on by default) to check once at startup.

![About window with an update available](images/about-update.png)

1. GlossCode requests `https://api.github.com/repos/grahamrkf/glosscode/releases/latest`. This returns the newest published release that isn't a draft or pre-release. No account or token is needed, and nothing is sent except the request itself.
2. It compares the release's tag with its own version. If the release is newer, it shows the version, the release notes and a download button.
3. An installed copy offers the installer; a portable copy offers the portable archive. **Other downloads** opens the release page.
4. The download goes to the user's Downloads folder. GlossCode checks it against `SHA256SUMS.txt` from the same release and refuses a file that doesn't match. On Windows it then offers to close and run the installer. On Linux it opens the folder, since installing a package needs the system's package tool.

If GitHub can't be reached, or limits requests (60 an hour per network address without a token), the window says so and nothing else happens. The startup check stays silent unless there is an update.

The platform file gets one more function for this: download a URL to a file (WinHTTP on Windows, libcurl on Linux). The request to the Releases API can go through the webview, since it is plain HTTPS.

## What a first release needs

The UI, data, icons, the packaging plan, the core and the program exist. Before binaries can be published, these are still needed, roughly in this order:

| | Item | Status |
|---|---|---|
| ✓ | UI, dictionary, rules, built-in library, sample programs | Done. The program's build leaves the sample programs out (`cmake/bundle-ui.cmake`); they're `GlossCode-<version>-examples.zip` |
| ✓ | App icon (`assets/logo/glosscode.ico`, PNGs) | Done |
| ✓ | License (MIT) | Done |
| ✓ | Where user files go, portable mode, single executable plan ([architecture.md](architecture.md#packaging)) | Written down |
| ✓ | Version number and release file names | This page |
| ✓ | **Core in C**: reading and writing files | Done (`src/core/`). The gloss, checks and simulation run in the UI's JavaScript |
| – | **Platform files** `platform_win32.c` and `platform_posix.c` | Done except the download function and file watching |
| – | **Webview shell**: window, bindings between the UI and the core, embedded UI and data | Done for Open, Save, Save As and About; plus the home page, recent files and default machines (`settings.json`) |
| ✓ | **Build script** (CMake) for MinGW-w64 on Windows and gcc on Linux, with webview and nativefiledialog-extended added as pinned dependencies | Done, with CI on Windows and Linux ([building.md](building.md)) |
| ✓ | **Windows resource file**: icon, version info shown in the file's Properties | Done (`src/app/glosscode.rc.in`) |
| ✓ | **Windows installer script** (Inno Setup): per-user install, Start menu entry, uninstaller, optional file type associations with their own icons | Done (`packaging/windows/glosscode.iss`, `scripts/package-windows.ps1`) |
| ✓ | **Linux packages**: `.desktop` file and icon, `.deb` and `.rpm` (nFPM builds both from one file) | Done (`packaging/linux/`, `scripts/package-linux.sh`) |
| ✓ | **Release workflow** (GitHub Actions): on a `v*` tag, build on Windows and Linux, package, write `SHA256SUMS.txt`, and create a draft release | Done (`.github/workflows/release.yml`) |
| ✓ | **Third-party notices** for webview (MIT) and nativefiledialog-extended (zlib), shipped with every release | In every package and archive |
| ✓ | `CHANGELOG.md` | Done |
| – | **Code signing** for the Windows .exe and installer | Optional for a first release; see below |

### Code signing

Unsigned Windows programs still run, but SmartScreen shows "Windows protected your PC" until the file builds a download reputation, and the user has to click **More info › Run anyway**. Signing removes most of that. The options are a code signing certificate from a certificate authority, or a cloud signing service such as Azure Trusted Signing; both cost a yearly fee and need identity verification. A first release can ship unsigned with a note in the release description explaining the warning, and add signing later without changing anything else.

Linux packages are not usually signed for direct downloads; `SHA256SUMS.txt` covers integrity.

## Making a release

1. Update `VERSION` and add the version's section to `CHANGELOG.md` (`## [0.2.0] - <date>`), run `node scripts/make-ui-data.mjs`, and merge.
2. Tag the merge commit: `git tag v0.2.0 && git push origin v0.2.0`. Or, without pushing a tag, run the workflow by hand on `main` (Actions › Release › Run workflow): it drafts the release for `VERSION` the same way, and publishing the draft makes the tag on that commit. That new tag starts the workflow again, which sees the release is already published and stops, so no second draft is made.
3. The release workflow (`.github/workflows/release.yml`) checks that the tag matches `VERSION`, builds and packages everything, writes `SHA256SUMS.txt`, and creates a **draft** release with the files attached and the changelog section as its notes (`scripts/release-notes.sh`). A version with a suffix (`0.2.0-beta.1`) is marked as a pre-release.
4. Install and run each file on a clean Windows and Linux computer, then publish the draft. Publishing is what makes the update check see it.

If the workflow fails, fix it on `main`, delete the tag (`git push origin :v0.2.0`, and any draft it made), and tag again.

## The website

The website (https://grahamrkf.github.io/glosscode/) is published by `.github/workflows/pages.yml` on every push to main that changes it, with no release needed: the landing page, the web app at `/app/`, the demo at `/try/`, and `/download/`, which reads the newest published release's files from the GitHub API, so it shows a new release as soon as it's published. A release made before the web zip existed can get it with Actions › Add web app to release (`.github/workflows/web-release-file.yml`), which builds the zip on main, attaches it to the release for `VERSION` and adds its line to `SHA256SUMS.txt`.

