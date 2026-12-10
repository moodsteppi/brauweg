# @brauweg/raid-kern

Simulation von **Göttingen Raid** (Zombie-Extraction im echten Göttingen): Raum mit 24 Plätzen, Bots, Horde,
Kampf, Beute, Versteck. Läuft serverseitig im Gateway `packages/server/src/realtime/raid.ts` (`/ws/raid`) und
offline im Client (`packages/client/raid/`).

**Nicht hier ändern.** Die Dateien unter `src/` kommen aus der Werkstatt (`entwuerfe/pc-spiel/spiel`, eigenes
lokales Repo) und werden mit `python werkzeug/nach_broweg.py <arbeitsbaum>` übertragen — eine Änderung hier
überschreibt der nächste Abgleich. Die Importe stehen auf `.js` (NodeNext); Vite löst sie im Client auf die `.ts`
auf.
