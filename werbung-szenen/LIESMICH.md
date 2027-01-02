# Spielszenen für das Werbevideo aufnehmen

Nur ein Arbeitsordner auf einem Zweig, kommt nie nach staging.

1. Abhängigkeiten wie gewohnt (`npm ci`, falls `node_modules` fehlt), dann die Pakete bauen, die der Client braucht (Kern: `node_modules/.bin/tsc -p packages/schuhkarton-kern`, sonst `npm run build`).
2. `node node_modules/vite/bin/vite.js build --config werbung-szenen/bau.mjs` → `werbung-szenen/stand/`, rund 15 s.
3. `PORT=5250 bash werbung-szenen/dreh.sh NAME1,NAME2` → `werbung-szenen/roh/NAME.mp4`. Zwei bis drei Bahnen nebeneinander, jede mit eigenem PORT.
