# dræd

Editor in de browser voor eendraadschema's en situatieschema's (Belgisch AREI). Statische site zonder buildstap, met een optionele kleine server voor projectopslag: `index.html` laadt de scripts in `src/` als gewone `<script>`-tags. Ze delen één globale scope, de volgorde in `index.html` telt.

## Opbouw

- `src/core.js`: gedeelde toestand (`data`, `sel`, `dirty`, `view`) en hulpfuncties (`$`, `esc`, `uid`, `cur()`, `floors()`, `floorById()`).
- `src/tekening.js`: `drawSVG(schema, kleuren)` tekent het eendraadschema. `UIC` voor in de editor, `PRINTC` voor de SVG-export.
- `src/muren.js`: muurlogica op basis van `verdieping.muren`: `fitPoint`, `snapPoint`, `spreadPoint`, `labelSpots`. Voor het muurgereedschap: `wallSnap`, `makeWall` en `syncPlanWalls`, die de muurgroep `<g fill="#2B2F33">` in het plan-SVG herschrijft na elke wijziging.
- `src/openingen.js`: deuren en ramen (`verdieping.deuren`, `verdieping.ramen`). Oude plannen hebben ze enkel in de SVG: `leesOpeningen` leest ze daaruit, en bij de eerste wijziging herschrijft `syncPlanWalls` ze als `<g data-draed="openingen">`.
- `src/export-eds.js`: `toEDS(schema, verdiepingen, net)` schrijft het EDS-formaat (versie 4, `TXT0040000` + JSON) van eendraadschema.goethals-jacobs.be, inclusief `sitplanjson` met een pagina per verdieping.
- `src/grondplan.js`: tabblad Grondplan, punten plaatsen en verslepen, verdiepingen beheren en plannen importeren.
- `src/kasten.js`: weergave Kasten (vooraanzicht en kringlijst per bord) en het punt `kast` op het grondplan. De hoofdkast is de wortel van het schema; een punt `{soort:"kast"}` verwijst met `kring` naar de id van de kast.
- `src/editor.js`: lijstweergave, samenvatting en bewerkpaneel voor toestellen.
- `src/server.js`: openen en bewaren op een eigen server. Bij het opstarten zoekt `bootServer()` naar `api/projecten`; is die er niet (GitHub Pages), dan blijft `online` onwaar en werkt alles met lokale bestanden. Beide manieren moeten blijven werken. Met server bewaart `autosave()` elke wijziging vanzelf, haalt `kijkBij()` om de 5 seconden wijzigingen van elders binnen en voegt `voegSamen()` beide kanten samen (null bij een echte botsing).
- `server/draed.py`: die server (enkel Python-standaardbibliotheek), met ETag tegen overschrijven en oude versies in `versies/`. `deploy/`: de container.
- `src/app.js`: ongedaan maken, bestanden openen en bewaren, alle gebeurtenissen, opstarten.
- `src/stijl.css`: kleuren als tokens op `:root`. Eén zacht wit thema, bewust zonder donkere modus.

## Gegevensmodel

Zie het voorbeeld `voorbeeld/demo.draed.json` en de README. Een toestel in de boom heeft `soort` (voeding, diff, scheider, automaat, kast, klem), `status` (bestaand, controleren, gepland, vervalt) en `children`. Punten verwijzen met `kring` naar de id van een automaat en met `verdieping` naar een verdieping. Pas je het model aan, verhoog dan `VERSIE` in `app.js` en breid `migrate()` uit.

## Regels

- Gebruikersteksten in het Nederlands (Vlaams), geen em-dashes.
- Echte projectbestanden van gebruikers horen nooit in de repo: alleen verzonnen voorbeelden in `voorbeeld/`.
- Wijzigingen aan de gegevens gaan via `touch()`, zodat ongedaan maken, het concept in localStorage en de weergave mee volgen.
- Kringen met status `vervalt` gaan niet mee in de export.

## Testen

- `node --test tests/*.test.mjs` controleert de export en het samenvoegen zonder browser.
- `python3 -m unittest discover tests` controleert de projectopslag.
- Bij wijzigingen aan `export-eds.js`: laad een export ook in de echte tool (clone github.com/igoethal/eendraadschema, `npm ci && npx vite build`, open `dist/index.html`, gebruik de bestandsinvoer `#importfile`) en controleer `structure.toSVG(...)` en `structure.sitplan.toSitPlanPrint(false)`.
- Lokaal draaien: `python3 -m http.server` in de hoofdmap.
- Na zichtbare wijzigingen aan de interface: maak de README-afbeeldingen opnieuw met `node tools/schermafbeeldingen.mjs http://localhost:8000/` (lokale server nodig). Het script gebruikt alleen de voorbeeldwoning.
