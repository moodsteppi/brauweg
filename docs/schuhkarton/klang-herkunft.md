# Fangjagd: Herkunft der Aufnahmen

Erzeugt von `scripts/fangjagd-klang-bauen.py`, nicht von Hand ändern. Alle Quellen stehen laut Angabe der Sammlungen unter **CC0 1.0** (gemeinfrei, ohne Pflicht zur Nennung).

| Paket (npm) | Kürzel | Lizenzangabe | Was drin ist |
|---|---|---|---|
| `game-sound-effects` | `ordner/datei` | README: alle Klänge CC0 1.0 | Kenney (`impact-sounds`, `rpg-audio`, `sci-fi-sounds`), OpenGameArt (`opengameart`), Freesound über FSD50K (`freesound`) |
| `media-cut-workbench-sounds-sfx` | `media-cut/nummer` | `sounds.json`: `CC0-1.0` je Datei | Aufnahmen aus den in Klammern genannten Sammlungen; die gerechneten Klänge des Pakets sind ausgeschlossen |

**Noch zu prüfen, bevor die Tonspur in die Produktion geht:** Bei den Aufnahmen aus `opengameart/` und `freesound/` ist die Lizenz nicht auf der Seite jeder einzelnen Datei nachgesehen, sondern der Sammlung geglaubt. Urheber und Ursprung je Datei stehen nicht im npm-Paket; laut dessen README listet sie `more-sounds.json` in seinem Repo. Die Kenney-Pakete sind dieselben wie in `docs/KLANG.md`.

Geschnitten, gefiltert, gemischt und auf gleiche Lautheit gebracht hat sie das Skript.

| Stück in der Tonspur | Gemischt aus |
|---|---|
| `schritt_holz` | `impact-sounds/footstep_wood_000`, `impact-sounds/footstep_wood_001`, `impact-sounds/footstep_wood_002`, `impact-sounds/footstep_wood_003`, `impact-sounds/footstep_wood_004`, `impact-sounds/impactWood_light_000`, `impact-sounds/impactWood_light_001`, `impact-sounds/impactWood_light_002`, `impact-sounds/impactWood_light_003`, `impact-sounds/impactWood_light_004`, `rpg-audio/footstep00`, `rpg-audio/footstep03`, `rpg-audio/footstep04`, `rpg-audio/footstep06`, `rpg-audio/footstep08` |
| `schritt_teppich` | `impact-sounds/footstep_carpet_000`, `impact-sounds/footstep_carpet_001`, `impact-sounds/footstep_carpet_003`, `impact-sounds/footstep_carpet_004`, `rpg-audio/cloth1`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4` |
| `schritt_stein` | `impact-sounds/footstep_concrete_000`, `impact-sounds/footstep_concrete_001`, `impact-sounds/footstep_concrete_002`, `impact-sounds/footstep_concrete_003`, `impact-sounds/footstep_concrete_004`, `opengameart/hammer-3`, `opengameart/hammer-4`, `rpg-audio/footstep00`, `rpg-audio/footstep01`, `rpg-audio/footstep07`, `rpg-audio/footstep09` |
| `schritt_schnee` | `impact-sounds/footstep_snow_000`, `impact-sounds/footstep_snow_001`, `impact-sounds/footstep_snow_002`, `impact-sounds/footstep_snow_003`, `impact-sounds/footstep_snow_004` |
| `schritt_wasser` | `opengameart/splash-1`, `opengameart/splash-2`, `opengameart/splash-4`, `opengameart/splash-5`, `opengameart/squish-3`, `opengameart/squish-4`, `opengameart/swim-1` |
| `schritt_gras` | `impact-sounds/footstep_grass_000`, `impact-sounds/footstep_grass_001`, `impact-sounds/footstep_grass_002`, `impact-sounds/footstep_grass_003`, `impact-sounds/footstep_grass_004`, `opengameart/leaves-1`, `opengameart/leaves-2`, `opengameart/leaves-3`, `opengameart/leaves-4`, `opengameart/leaves-5` |
| `schritt_erde` | `impact-sounds/footstep_grass_001`, `impact-sounds/footstep_grass_002`, `impact-sounds/footstep_grass_003`, `impact-sounds/footstep_grass_004`, `opengameart/dig-1` |
| `schritt_blech` | `impact-sounds/footstep_concrete_000`, `impact-sounds/footstep_concrete_001`, `impact-sounds/footstep_concrete_002`, `impact-sounds/footstep_concrete_003`, `impact-sounds/impactMetal_medium_000`, `impact-sounds/impactMetal_medium_001`, `impact-sounds/impactMetal_medium_003`, `impact-sounds/impactMetal_medium_004`, `impact-sounds/impactTin_medium_000`, `impact-sounds/impactTin_medium_001`, `impact-sounds/impactTin_medium_002`, `impact-sounds/impactTin_medium_003`, `rpg-audio/footstep00`, `rpg-audio/footstep04`, `rpg-audio/footstep06`, `rpg-audio/footstep08` |
| `schritt_pappe` | `impact-sounds/impactGeneric_light_000`, `impact-sounds/impactGeneric_light_001`, `impact-sounds/impactGeneric_light_002`, `impact-sounds/impactGeneric_light_003`, `rpg-audio/bookPlace1` |
| `schritt_stoff` | `impact-sounds/footstep_carpet_000`, `impact-sounds/footstep_carpet_001`, `impact-sounds/footstep_carpet_003`, `impact-sounds/footstep_carpet_004`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4` |
| `sprung` | `media-cut/001` (Ben Burnes · Micro Pack - Organic Wooshes), `media-cut/002` (Ben Burnes · Micro Pack - Organic Wooshes), `media-cut/003` (Ben Burnes · Micro Pack - Organic Wooshes), `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4`, `rpg-audio/footstep02`, `rpg-audio/footstep05`, `rpg-audio/footstep07` |
| `landung` | `impact-sounds/impactSoft_medium_000`, `impact-sounds/impactSoft_medium_001`, `impact-sounds/impactSoft_medium_002`, `rpg-audio/cloth1`, `rpg-audio/cloth2`, `rpg-audio/cloth4`, `rpg-audio/footstep01`, `rpg-audio/footstep04`, `rpg-audio/footstep06` |
| `aufprall` | `impact-sounds/impactPunch_medium_000`, `impact-sounds/impactPunch_medium_002`, `impact-sounds/impactPunch_medium_003`, `impact-sounds/impactSoft_heavy_000`, `impact-sounds/impactSoft_heavy_001`, `impact-sounds/impactSoft_heavy_002`, `rpg-audio/cloth1`, `rpg-audio/cloth3`, `rpg-audio/footstep01`, `rpg-audio/footstep08`, `rpg-audio/footstep09` |
| `klettern` | `impact-sounds/footstep_grass_000`, `impact-sounds/footstep_grass_001`, `impact-sounds/footstep_grass_002`, `impact-sounds/footstep_grass_003`, `opengameart/leaves-1`, `opengameart/leaves-2`, `opengameart/leaves-3`, `opengameart/leaves-5`, `opengameart/twig_snap-1`, `opengameart/twig_snap-2` |
| `klettern_holz` | `impact-sounds/impactWood_light_000`, `impact-sounds/impactWood_light_001`, `impact-sounds/impactWood_light_002`, `impact-sounds/impactWood_light_004`, `rpg-audio/cloth2`, `rpg-audio/cloth4`, `rpg-audio/creak3`, `rpg-audio/footstep00`, `rpg-audio/footstep03`, `rpg-audio/footstep06`, `rpg-audio/footstep08` |
| `klettern_stoff` | `impact-sounds/impactSoft_medium_000`, `impact-sounds/impactSoft_medium_001`, `impact-sounds/impactSoft_medium_002`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4`, `rpg-audio/handleSmallLeather2` |
| `versteck_laub` | `opengameart/leaves-1`, `opengameart/leaves-2`, `opengameart/leaves-3`, `opengameart/leaves-4`, `opengameart/leaves-5`, `opengameart/twig_snap-1` |
| `versteck_papier` | `opengameart/paper-1`, `opengameart/paper-2`, `opengameart/paper-4`, `opengameart/paper-5` |
| `versteck_pappe` | `opengameart/paper-2`, `opengameart/paper-5`, `rpg-audio/bookOpen`, `rpg-audio/bookPlace1`, `rpg-audio/bookPlace3` |
| `versteck_stoff` | `impact-sounds/impactSoft_medium_000`, `impact-sounds/impactSoft_medium_001`, `impact-sounds/impactSoft_medium_002`, `rpg-audio/cloth1`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4`, `rpg-audio/dropLeather` |
| `versteck_tasse` | `freesound/porcelain-1`, `freesound/porcelain-2`, `freesound/porcelain-4`, `freesound/porcelain-5`, `rpg-audio/cloth2`, `rpg-audio/cloth4` |
| `versteck_moebel` | `impact-sounds/impactWood_light_000`, `impact-sounds/impactWood_light_001`, `impact-sounds/impactWood_light_003`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4`, `rpg-audio/footstep02`, `rpg-audio/footstep05`, `rpg-audio/footstep07` |
| `zappeln` | `rpg-audio/cloth1`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4` |
| `geworfen` | `media-cut/001` (Ben Burnes · Micro Pack - Organic Wooshes), `media-cut/002` (Ben Burnes · Micro Pack - Organic Wooshes), `media-cut/003` (Ben Burnes · Micro Pack - Organic Wooshes), `rpg-audio/cloth1`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4` |
| `bekleckst` | `opengameart/splash-4`, `opengameart/squish-3`, `opengameart/squish-4`, `opengameart/squish-5` |
| `einschlag` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_003`, `impact-sounds/impactPunch_heavy_001`, `impact-sounds/impactPunch_heavy_003`, `impact-sounds/impactWood_heavy_000`, `impact-sounds/impactWood_heavy_001`, `opengameart/ground_slam-1`, `opengameart/ground_slam-2`, `opengameart/thunder-1`, `sci-fi-sounds/explosionCrunch_000` |
| `beben` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_001`, `impact-sounds/impactSoft_heavy_002`, `opengameart/dishes-4`, `opengameart/thunder-1`, `sci-fi-sounds/lowFrequency_explosion_000` |
| `fehlgriff` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_001`, `impact-sounds/impactPlank_medium_002`, `impact-sounds/impactPunch_medium_000`, `impact-sounds/impactPunch_medium_001`, `impact-sounds/impactPunch_medium_002`, `opengameart/slap-1`, `rpg-audio/cloth2`, `rpg-audio/cloth3`, `rpg-audio/cloth4` |
| `packen` | `media-cut/028` (Ben Burnes · Micro Pack - CaptSubtle - Melon), `impact-sounds/impactPunch_medium_000`, `impact-sounds/impactPunch_medium_001`, `rpg-audio/cloth2`, `rpg-audio/cloth4` |
| `entwischt` | `media-cut/001` (Ben Burnes · Micro Pack - Organic Wooshes), `media-cut/003` (Ben Burnes · Micro Pack - Organic Wooshes), `opengameart/pop-2`, `rpg-audio/cloth2`, `rpg-audio/cloth4` |
| `ranken_halten` | `opengameart/leaves-1`, `opengameart/leaves-5`, `opengameart/twig_snap-1`, `opengameart/twig_snap-2` |
| `karton_rein` | `impact-sounds/impactSoft_medium_000`, `opengameart/paper-2`, `rpg-audio/bookPlace1`, `rpg-audio/bookPlace2`, `rpg-audio/bookPlace3` |
| `klebeband` | `media-cut/164` (Ben Burnes · Micro Pack - Paper Cutter), `opengameart/paper-3`, `opengameart/zipper-1`, `rpg-audio/bookPlace3` |
| `moebel_hoch` | `impact-sounds/impactWood_light_000`, `impact-sounds/impactWood_medium_000`, `opengameart/sawing-1`, `rpg-audio/creak2` |
| `moebel_hin` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_001`, `impact-sounds/impactPlank_medium_002`, `impact-sounds/impactPlank_medium_003`, `impact-sounds/impactPlank_medium_004`, `impact-sounds/impactWood_heavy_000`, `impact-sounds/impactWood_heavy_003`, `impact-sounds/impactWood_heavy_004`, `impact-sounds/impactWood_medium_000`, `impact-sounds/impactWood_medium_001`, `impact-sounds/impactWood_medium_002`, `rpg-audio/bookPlace1`, `rpg-audio/bookPlace2`, `rpg-audio/bookPlace3` |
| `karton_hoch` | `opengameart/paper-2`, `opengameart/paper-5`, `rpg-audio/bookOpen` |
| `karton_hin` | `impact-sounds/impactGeneric_light_000`, `impact-sounds/impactGeneric_light_001`, `opengameart/paper-2`, `rpg-audio/bookPlace1`, `rpg-audio/bookPlace2` |
| `weggeweht` | `media-cut/005` (Ben Burnes · Micro Pack - Organic Wooshes), `opengameart/paper-1`, `opengameart/paper-2`, `opengameart/paper-5`, `opengameart/whoosh-4`, `rpg-audio/bookPlace3` |
| `holz_bricht` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_004`, `impact-sounds/impactWood_medium_000`, `opengameart/twig_snap-1`, `opengameart/wood_chop-1`, `opengameart/wood_chop-4` |
| `pappe_reisst` | `media-cut/164` (Ben Burnes · Micro Pack - Paper Cutter), `opengameart/paper-5`, `rpg-audio/bookPlace2` |
| `tasse_zerspringt` | `freesound/porcelain-4`, `impact-sounds/impactGlass_light_001`, `impact-sounds/impactGlass_light_002`, `opengameart/dishes-2`, `opengameart/dishes-4` |
| `stoff_platzt` | `media-cut/164` (Ben Burnes · Micro Pack - Paper Cutter), `impact-sounds/impactSoft_heavy_000`, `opengameart/leaves-3`, `rpg-audio/cloth3` |
| `blech_beult` | `impact-sounds/impactMetal_medium_000`, `opengameart/clang-1`, `rpg-audio/metalPot2` |
| `dielen` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_003`, `impact-sounds/impactWood_light_000`, `impact-sounds/impactWood_light_002`, `impact-sounds/impactWood_medium_000`, `impact-sounds/impactWood_medium_001`, `opengameart/sawing-1` |
| `klappe` | `impact-sounds/impactGeneric_light_000`, `impact-sounds/impactGeneric_light_001`, `impact-sounds/impactGeneric_light_002`, `impact-sounds/impactGeneric_light_003`, `rpg-audio/creak3`, `rpg-audio/doorClose_4` |
| `gitter` | `freesound/gate-1`, `impact-sounds/impactMetal_light_000`, `impact-sounds/impactMetal_light_002`, `impact-sounds/impactMetal_light_004`, `impact-sounds/impactMetal_medium_000`, `rpg-audio/cloth2` |
| `broeckeln` | `impact-sounds/footstep_concrete_000`, `impact-sounds/footstep_concrete_001`, `impact-sounds/footstep_concrete_002`, `impact-sounds/footstep_concrete_003`, `impact-sounds/footstep_concrete_004`, `impact-sounds/impactMining_000`, `opengameart/dig-1` |
| `seil` | `rpg-audio/clothBelt`, `rpg-audio/clothBelt2`, `rpg-audio/creak1`, `rpg-audio/creak3`, `rpg-audio/metalClick` |
| `rohr_rutscht` | `opengameart/bubbles-3`, `opengameart/clang-3`, `opengameart/squish-4`, `rpg-audio/cloth1`, `rpg-audio/cloth3` |
| `rolle_rutscht` | `impact-sounds/impactSoft_medium_001`, `opengameart/paper-2`, `opengameart/paper-5`, `rpg-audio/bookPlace1`, `rpg-audio/cloth3` |
| `pappe_schlupf` | `opengameart/paper-2`, `opengameart/paper-5`, `rpg-audio/bookOpen`, `rpg-audio/bookPlace2`, `rpg-audio/bookPlace3` |
| `zugenagelt` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_001`, `impact-sounds/impactWood_medium_000`, `impact-sounds/impactWood_medium_001`, `impact-sounds/impactWood_medium_002`, `impact-sounds/impactWood_medium_003` |
| `tuer_auf` | `impact-sounds/impactPlank_medium_002`, `rpg-audio/creak1`, `rpg-audio/doorOpen_1` |
| `tuer_zu` | `impact-sounds/impactWood_medium_000`, `rpg-audio/creak3`, `rpg-audio/doorClose_1` |
| `ausgang_auf` | `impact-sounds/impactPlank_medium_004`, `impact-sounds/impactWood_heavy_000`, `impact-sounds/impactWood_light_000`, `opengameart/twig_snap-1`, `opengameart/wood_chop-4`, `rpg-audio/creak2`, `rpg-audio/doorOpen_2` |
| `nesteln` | `opengameart/unlock-1`, `opengameart/unlock-2`, `opengameart/unlock-3`, `opengameart/unlock-4`, `rpg-audio/metalClick` |
| `knack_gut` | `opengameart/reload-3`, `opengameart/unlock-4`, `rpg-audio/metalClick` |
| `knack_fehler` | `impact-sounds/impactMetal_light_001`, `impact-sounds/impactMetal_light_002`, `opengameart/unlock-2`, `opengameart/unlock-3`, `rpg-audio/handleCoins2`, `rpg-audio/metalLatch` |
| `riegel` | `impact-sounds/impactMetal_light_001`, `impact-sounds/impactWood_light_000`, `opengameart/lever-1`, `rpg-audio/metalLatch` |
| `scheppern` | `impact-sounds/impactMetal_medium_003`, `impact-sounds/impactTin_medium_003`, `rpg-audio/metalPot2`, `rpg-audio/metalPot3` |
| `ente_quietscht` | `impact-sounds/impactSoft_medium_000`, `impact-sounds/impactSoft_medium_001`, `opengameart/bicycle_horn-1` |
| `diele_knarrt` | `impact-sounds/impactWood_light_000`, `impact-sounds/impactWood_light_002`, `rpg-audio/creak1`, `rpg-audio/creak2` |
| `diele_klappt` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_003`, `impact-sounds/impactPlank_medium_004`, `impact-sounds/impactWood_medium_000`, `impact-sounds/impactWood_medium_001`, `impact-sounds/impactWood_medium_002` |
| `gloeckchen` | `opengameart/bell-2`, `opengameart/bell-5` |
| `folie_knallt` | `opengameart/plastic-1`, `opengameart/plastic-3`, `opengameart/pop-1`, `opengameart/pop-4` |
| `kruemel_knirschen` | `impact-sounds/footstep_snow_000`, `impact-sounds/footstep_snow_003`, `opengameart/eat-2`, `opengameart/eat-3` |
| `dose_scheppert` | `impact-sounds/impactMetal_light_000`, `impact-sounds/impactMetal_light_001`, `impact-sounds/impactMetal_light_002`, `impact-sounds/impactMetal_light_003`, `impact-sounds/impactTin_medium_000`, `impact-sounds/impactTin_medium_001`, `impact-sounds/impactTin_medium_003`, `impact-sounds/impactTin_medium_004`, `rpg-audio/metalPot2`, `rpg-audio/metalPot3` |
| `dosen_rollen` | `impact-sounds/impactMetal_light_002`, `impact-sounds/impactTin_medium_001`, `impact-sounds/impactTin_medium_004` |
| `murmel_klickt` | `impact-sounds/impactGlass_light_000`, `impact-sounds/impactGlass_light_002`, `impact-sounds/impactGlass_light_004` |
| `murmeln_rollen` | `impact-sounds/impactGeneric_light_002`, `impact-sounds/impactGlass_light_004`, `impact-sounds/impactWood_light_001` |
| `klirren` | `freesound/porcelain-1`, `freesound/porcelain-5`, `impact-sounds/impactGlass_light_001`, `impact-sounds/impactGlass_light_002`, `impact-sounds/impactMetal_light_003`, `opengameart/dishes-4` |
| `alien_schritt` | `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_001`, `impact-sounds/impactPlank_medium_002`, `impact-sounds/impactPlank_medium_003`, `impact-sounds/impactPunch_heavy_000`, `impact-sounds/impactPunch_heavy_002`, `impact-sounds/impactPunch_heavy_003`, `impact-sounds/impactPunch_heavy_004`, `impact-sounds/impactSoft_heavy_000`, `impact-sounds/impactSoft_heavy_001`, `impact-sounds/impactSoft_heavy_003`, `impact-sounds/impactSoft_heavy_004`, `rpg-audio/creak1`, `rpg-audio/creak2` |
| `panne_kessel` | `impact-sounds/impactTin_medium_000`, `opengameart/hiss-1`, `opengameart/hiss-3`, `opengameart/steam_whistle-1`, `opengameart/steam_whistle-2` |
| `kessel_pfeift` | `opengameart/hiss-1`, `opengameart/hiss-2`, `opengameart/hiss-3`, `opengameart/steam_whistle-2` |
| `panne_fliege` | `freesound/bee-2`, `impact-sounds/impactGlass_light_000` |
| `panne_suppe` | `freesound/frying_sizzle-2`, `impact-sounds/impactMetal_light_001`, `impact-sounds/impactMetal_light_002`, `opengameart/bubbles-1`, `opengameart/bubbles-2`, `opengameart/bubbles-5`, `rpg-audio/metalPot2` |
| `panne_kabel` | `media-cut/066` (Ben Burnes · bb - Keyboard Sounds (Mar 2021)), `freesound/matchstick-1`, `opengameart/electric-1`, `opengameart/lever-1` |
| `panne_rohr` | `impact-sounds/impactMetal_medium_003`, `opengameart/car_crash-2`, `opengameart/splash-2`, `opengameart/splash-3`, `opengameart/splash-5`, `opengameart/spray-2`, `opengameart/toilet_flush-3`, `rpg-audio/metalPot3` |
| `trommel` | `freesound/generator-1`, `impact-sounds/impactSoft_heavy_001`, `impact-sounds/impactSoft_heavy_003`, `impact-sounds/impactSoft_heavy_004`, `impact-sounds/impactTin_medium_000`, `impact-sounds/impactTin_medium_002` |
| `panne_teller` | `freesound/porcelain-1`, `freesound/porcelain-3`, `freesound/porcelain-4`, `freesound/porcelain-5`, `opengameart/dishes-2`, `opengameart/dishes-3`, `opengameart/dishes-4` |
| `panne_katze` | `opengameart/cat-1`, `opengameart/cat-3`, `opengameart/hiss-1` |
| `panne_muell` | `impact-sounds/impactTin_medium_000`, `impact-sounds/impactTin_medium_001`, `impact-sounds/impactTin_medium_002`, `impact-sounds/impactTin_medium_003`, `impact-sounds/impactTin_medium_004`, `opengameart/car_crash-1`, `opengameart/paper-4`, `opengameart/plastic-1`, `opengameart/plastic-2`, `rpg-audio/metalPot1`, `rpg-audio/metalPot2`, `rpg-audio/metalPot3` |
| `panne_buecher` | `impact-sounds/impactSoft_medium_000`, `impact-sounds/impactWood_medium_001`, `rpg-audio/bookClose`, `rpg-audio/bookFlip1`, `rpg-audio/bookFlip2`, `rpg-audio/bookPlace1`, `rpg-audio/bookPlace2`, `rpg-audio/bookPlace3` |
| `panne_lampe` | `impact-sounds/impactGlass_light_000`, `impact-sounds/impactGlass_light_001`, `impact-sounds/impactGlass_light_002`, `impact-sounds/impactGlass_light_003`, `opengameart/dishes-2`, `opengameart/electric-1`, `opengameart/pop-1` |
| `panne_schalter` | `media-cut/066` (Ben Burnes · bb - Keyboard Sounds (Mar 2021)), `media-cut/067` (sound-cc0（code4fukui）), `freesound/generator-2`, `opengameart/lever-1`, `opengameart/lever-2` |
| `abzug_knarzt` | `freesound/gate-2`, `impact-sounds/impactMetal_medium_000`, `rpg-audio/creak1`, `rpg-audio/creak2`, `rpg-audio/metalLatch` |
| `laser_laedt` | `freesound/generator-1`, `freesound/lighter-4`, `freesound/matchstick-5`, `opengameart/electric-1` |
| `laser_schuss` | `impact-sounds/impactPunch_heavy_000`, `opengameart/gunshot-1`, `opengameart/whip-1`, `sci-fi-sounds/explosionCrunch_001`, `sci-fi-sounds/laserLarge_000` |
| `laser_treffer` | `freesound/frying_sizzle-2`, `impact-sounds/impactMetal_light_000`, `opengameart/clang-2`, `opengameart/hiss-1`, `sci-fi-sounds/impactMetal_003` |
| `rohr_platzt` | `media-cut/164` (Ben Burnes · Micro Pack - Paper Cutter), `impact-sounds/impactMetal_medium_003`, `opengameart/car_crash-2`, `opengameart/splash-2`, `opengameart/splash-3`, `opengameart/spray-2`, `opengameart/toilet_flush-3`, `rpg-audio/metalPot3` |
| `stein_schabt` | `impact-sounds/impactMining_000`, `opengameart/ice-4`, `opengameart/sawing-1` |
| `domino_kippt` | `impact-sounds/footstep_concrete_000`, `impact-sounds/footstep_concrete_001`, `impact-sounds/impactPlank_medium_001`, `impact-sounds/impactPlank_medium_002`, `impact-sounds/impactWood_heavy_001`, `impact-sounds/impactWood_heavy_002`, `opengameart/hammer-4` |
| `regal_rumst` | `freesound/porcelain-3`, `impact-sounds/impactGlass_light_000`, `impact-sounds/impactGlass_light_001`, `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_004`, `impact-sounds/impactWood_heavy_000`, `impact-sounds/impactWood_heavy_001`, `opengameart/dishes-4` |
| `teller_scherben` | `freesound/porcelain-2`, `freesound/porcelain-4`, `impact-sounds/impactGlass_light_000`, `impact-sounds/impactGlass_light_001`, `impact-sounds/impactGlass_light_002`, `impact-sounds/impactGlass_light_003`, `impact-sounds/impactGlass_light_004`, `opengameart/dishes-2`, `opengameart/dishes-3` |
| `glas_rein` | `impact-sounds/impactGlass_heavy_002`, `impact-sounds/impactGlass_medium_001`, `impact-sounds/impactSoft_heavy_001`, `opengameart/leaves-1`, `opengameart/leaves-3`, `rpg-audio/cloth1` |
| `deckel_schraubt` | `impact-sounds/impactGlass_heavy_003`, `impact-sounds/impactGlass_medium_001`, `impact-sounds/impactMetal_light_001`, `opengameart/sawing-1`, `opengameart/wrench-1`, `rpg-audio/metalLatch`, `rpg-audio/metalPot3` |
| `glas_klopft` | `impact-sounds/impactGlass_heavy_000`, `impact-sounds/impactGlass_heavy_002`, `impact-sounds/impactGlass_heavy_003`, `impact-sounds/impactGlass_heavy_004`, `impact-sounds/impactPunch_medium_000`, `impact-sounds/impactPunch_medium_001`, `impact-sounds/impactPunch_medium_002`, `impact-sounds/impactPunch_medium_003` |
| `schluessel_ratscht` | `media-cut/133` (Ben Burnes · bb - Smol Mechanisms (May 2021)) |
| `auto_faehrt` | `impact-sounds/impactGeneric_light_003`, `impact-sounds/impactTin_medium_002`, `impact-sounds/impactWood_light_001`, `opengameart/spring-5`, `opengameart/turret-1` |
| `auto_springt` | `media-cut/002` (Ben Burnes · Micro Pack - Organic Wooshes), `impact-sounds/impactMetal_light_001`, `impact-sounds/impactPlank_medium_000`, `impact-sounds/impactPlank_medium_004`, `impact-sounds/impactTin_medium_001` |
| `auto_kracht` | `impact-sounds/impactMetal_medium_000`, `impact-sounds/impactTin_medium_000`, `impact-sounds/impactTin_medium_001`, `impact-sounds/impactTin_medium_002`, `opengameart/car_crash-1`, `opengameart/spring-4`, `rpg-audio/metalPot3` |
| `strom_knistert` | `media-cut/066` (Ben Burnes · bb - Keyboard Sounds (Mar 2021)), `freesound/lighter-4`, `freesound/matchstick-1`, `freesound/matchstick-2`, `freesound/matchstick-5`, `opengameart/electric-1`, `opengameart/lever-1`, `opengameart/lever-2` |
