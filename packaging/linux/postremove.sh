#!/bin/sh
# Runs after the .deb or .rpm is removed (nFPM puts it in the package; see nfpm.yaml): forget GlossCode's
# file types and icons, so files go back to their old icons.
if command -v update-mime-database >/dev/null 2>&1; then
    update-mime-database /usr/share/mime || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database -q /usr/share/applications || true
fi
exit 0
