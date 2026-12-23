# Datenschutz

Stand: Version 0.11.0

| Daten | Zweck | Wo | Wer sieht sie | Speicherdauer |
|---|---|---|---|---|
| Anmeldename, Handlung, Zeitpunkt | Protokoll: nachvollziehen, wer etwas geändert hat | Datenbank | alle Verwaltenden | 12 Monate, danach automatisch gelöscht |
| Anmeldename je Fassung | zeigen, wer eine Fassung hochgeladen hat | Datenbank | alle Verwaltenden | solange es die Fassung gibt, höchstens die letzten 10 |
| Anmeldename je offenem Upload | nur die eigene Person kann ihn veröffentlichen | Datenbank | niemand | höchstens 25 Stunden |
| Anmeldename und Adresse der eigenen Anfrage | Prüfseite | nur in der Antwort | die Person selbst | keine Speicherung |
| Alles oben, was gespeichert ist | Sicherung | verschlüsselte Dateien, siehe [inbetriebnahme.md](inbetriebnahme.md) | wer Datei **und** Passwort hat | höchstens etwa 5 Wochen, danach automatisch gelöscht. So lange steht auch Gelöschtes noch in einer Sicherung |

- Ein Cookie (`schema`): merkt sich das Farbschema, 12 Monate, nur nach eigener Wahl gesetzt, ohne Kennung. Eine Einwilligung ist dafür nicht nötig, weil es nur die gewünschte Einstellung speichert.
- Das Portal zeigt nie, wer etwas hochgeladen hat, wie die Datei heißt oder in welchem Ordner sie liegt. Beim Herunterladen erscheint der ursprüngliche Dateiname.
- Ob die Effekte an sind, merkt sich der Browser selbst (lokaler Speicher), nur nach eigener Wahl.
- Der Name eines Inhalts und die gelesene Seite darin stehen in der Adresse und damit im Verlauf des Browsers und, falls eingeschaltet, im Zugriffsprotokoll des Proxys.
- Werkzeuge können Werte speichern. Sie liegen nur in diesem Browser, der Server bekommt sie nicht. Sie bleiben, bis sie jemand löscht: beim Lesen, unter der Liste oder über den Browser. An einem gemeinsam benutzten Gerät sieht sie auch die nächste Person.
- Wie weit gescrollt wurde, merkt sich der Browser bis zum Schließen des Tabs, nur für das Neuladen. Es verlässt ihn nicht.
- Suchwörter speichert die App nicht. Sie stehen aber in der Adresse (`?q=`) und damit im Verlauf des Browsers und, falls eingeschaltet, im Zugriffsprotokoll des Proxys.
- Eingetragene Links öffnet erst der Browser der Person. Die fremde Seite erfährt dabei nicht, von welcher Seite der Klick kam. Alte Adressen stehen im Protokoll, ohne den Teil hinter `?` oder `#`.
- Beim Eintragen eines Links ruft der Server die Seite einmal ab, um Titel und Beschreibung vorzuschlagen. Die fremde Seite sieht dabei die öffentliche Internetadresse des Servers, den Zeitpunkt und die eingegebene Adresse, aber keinen Namen und nicht, welche App fragt. Gespeichert wird nur, was die Person danach selbst sichert. Links mit persönlichen Schlüsseln gehören nicht in das Feld.
- Keine Auswertung der Aufrufe, keine Personendaten im Log des Containers. Abgelehnte Zugriffe stehen dort mit Zeit, Grund und Seite.
- Hochgeladene Inhalte können selbst Personendaten enthalten. Dafür ist verantwortlich, wer sie einstellt; lesen kann sie jeder im internen Netz.
- **[OFFEN]** Das Protokoll hält Handlungen einzelner Personen fest. Mitbestimmung vor dem Start klären.
