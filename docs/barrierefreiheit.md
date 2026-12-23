# Barrierefreiheit

Ziel: WCAG 2.2 AA. Stand: Version 0.7.0

| Thema | Stand |
|---|---|
| Automatische Prüfung (axe) | alle Seiten in vier Breiten ohne Fund, bei jedem Pull Request |
| Umbruch bei 320 px | kein waagerechtes Scrollen, geprüft |
| Tastatur | Sprunglink zum Inhalt, sichtbarer Fokus |
| Klickflächen | 44 px in Kopf- und Fußzeile; Zeilen der Liste 32 px mit der Maus, am Tablet 48 px, am Handy Titel mindestens 32 px (gefordert: 24 px) |
| Fixierter Kopf am Handy | verdeckt nie, was den Fokus hat, per Test geprüft; in sehr niedrigen Fenstern scrollt er mit |
| Gekürzte Beschreibung | Screenreader lesen sie ganz; sichtbar ganz im Tooltip und auf der Leseseite, bei Werkzeugen und Links am Handy nicht |
| Dialoge | nativ, Fokus hinein und zurück, Esc schließt, Fehler steht im Dialog |
| Ziehen mit der Maus | nur Zusatz, alles geht auch mit Knöpfen und Tastatur |
| Meldungen | werden angesagt, Fehler bleiben stehen |
| Bewegung | Logo läuft höchstens fünf Sekunden, Matrix-Fehler eine Sekunde, Röhrenmonitor dreieinhalb. Effekte abschaltbar; bei „Bewegung reduzieren“ alles aus, ebenso beim Suchen |
| Effekte und Screenreader | der echte Text bleibt stehen, die Zeichen liegen nur optisch darüber |
| Suche | Trefferzahl wird angesagt, Pfeiltasten gehen durch die Titel, geht auch ohne JavaScript |
| Farbschemas | alle acht mit mindestens 4,5:1 für Text und Titelfarben, 3:1 für Ränder; per Test und axe geprüft |
| Eingebettete Inhalte | Rahmen trägt den Titel des Inhalts, jeder Inhalt lässt sich auch als eigene Seite öffnen |
| Neuer Tab | wird angesagt, sichtbar am Pfeil |
| Zustände und Art | immer mit Text oder Kürzel, nie nur Farbe |

Für hochgeladene Inhalte ist verantwortlich, wer sie einstellt; die App prüft ihre Barrierefreiheit nicht.

Nicht geprüft: Screenreader, echte Handys.
