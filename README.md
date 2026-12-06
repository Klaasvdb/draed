# dræd

Een editor in de browser voor het **eendraadschema** en de **situatieschema's** van een woning, volgens de Belgische AREI-conventies.

Je tekent je installatie als een boom (aansluiting, differentiëlen, kasten, kringen) en zet per kring de stopcontacten, lichtpunten, schakelaars en toestellen op het grondplan van elke verdieping. Daarna exporteer je alles naar [eendraadschema.goethals-jacobs.be](https://eendraadschema.goethals-jacobs.be), dat het schema met de officiële symbolen tekent en er een PDF van maakt.

## Wat het doet

- **Tekening**: het eendraadschema in de klassieke opbouw, met kaliber, kabel en fase per kring. Klik op een kring om ze te bewerken, op **+** om er een toe te voegen.
- **Grondplan**: punten per kring plaatsen, verslepen en nummeren (A1, A2, ...). Stopcontacten en schakelaars sluiten automatisch aan op de dichtstbijzijnde muur, labels ontwijken muren en andere symbolen.
- **Lijst**: dezelfde boom als overzicht, met de status van elk toestel (bestaand, te controleren, gepland, vervalt).
- **Meerdere schema's per project**, bijvoorbeeld de bestaande toestand naast de geplande werken.
- **Controle**: waarschuwt als er meer dan 8 kringen achter één 30 mA-differentieel hangen.
- **Export naar .eds** voor eendraadschema.goethals-jacobs.be, met het eendraadschema én een situatieschema per verdieping.
- **Ongedaan maken en opnieuw** met Ctrl+Z en Ctrl+Y.

## Je gegevens blijven bij jou

Een project is één bestand, `*.draed.json`, op je eigen computer. In Chrome en Edge leest en bewaart dræd dat bestand rechtstreeks (Ctrl+O, Ctrl+S). In andere browsers open je het via een bestandskiezer en bewaar je door te downloaden. Er gaat niets naar een server, ook niet als je dræd via GitHub Pages gebruikt.

Een grondplan en eendraadschema van je woning zijn persoonlijke gegevens: zet je eigen projectbestanden niet in deze repo. De `.gitignore` sluit `*.draed.json` buiten de map `voorbeeld/` uit.

## Gebruiken

Open `index.html` via een lokale webserver, of gebruik de versie op GitHub Pages:

```sh
python3 -m http.server 8000
# ga naar http://localhost:8000
```

Bij de start zie je een verzonnen voorbeeldwoning. Kies **Nieuw** voor een leeg project of **Openen** voor je eigen bestand.

### Een grondplan toevoegen

Kies in het tabblad Grondplan **Verdieping beheren** en importeer een SVG, PNG of JPG. Een oude scan kan je als **achtergrond** toevoegen om bestaande punten over te nemen.

Wil je dat punten op de muren aansluiten, dan heeft de verdieping een lijst `muren` nodig. Met `tools/plan_uit_muren.py` teken je uit zo'n lijst meteen een proper plan; zie `voorbeeld/plan-gelijkvloers.json`.

## Projectbestand

```jsonc
{
  "formaat": "draed", "versie": 2, "net": "3 x 400V + N", "actief": 0,
  "verdiepingen": [
    { "id": "gv", "naam": "Gelijkvloers", "w": 900, "h": 700,
      "plan": "<svg ...>",            // SVG-tekst of data-URL van een afbeelding
      "muren": [["h", 20, 880, 30, 18]], // richting, begin, einde, middellijn, dikte
      "achtergrond": "" }             // optionele hulplaag (data-URL)
  ],
  "schemas": [
    { "id": "s1", "naam": "Bestaande toestand", "bron": "",
      "root": { "soort": "voeding", "children": [ ... ] },
      "punten": [{ "kring": "<id van de automaat>", "soort": "stopcontact", "aantal": "2",
                   "verdieping": "gv", "x": 55, "y": 280 }] }
  ]
}
```

## Ontwikkelen

Gewone HTML, CSS en JavaScript zonder buildstap. Zie `CLAUDE.md` voor de opbouw van de code.

```sh
node --test tests/*.test.mjs
```

## Licentie

MIT, zie `LICENSE`. dræd gebruikt geen code van eendraadschema.goethals-jacobs.be (GPLv3); het schrijft enkel bestanden in het formaat dat die tool kan openen.
