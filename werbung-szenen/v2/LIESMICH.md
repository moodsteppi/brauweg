# Spielszenen für Video 2

Gleicher Ablauf wie eine Ebene höher, aber mit eigenem Bau (Helfer und Zugriffe für Käfer, Wannentiere und Dach):

1. `node node_modules/vite/bin/vite.js build --config werbung-szenen/v2/bau.mjs` → `werbung-szenen/v2/stand/`, rund 15 s. Nur nötig, wenn sich `bau.mjs` ändert.
2. `PORT=5260 bash werbung-szenen/v2/dreh.sh S01a,S09` → `werbung-szenen/v2/roh/NAME.mp4`. Zwei bis drei Bahnen nebeneinander, jede mit eigenem PORT.
