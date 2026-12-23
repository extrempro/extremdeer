export type Release = { version: string; date: string; items: string[] };

/** What people notice in the app, newest first. Technical changes only go into CHANGELOG.md. */
export const RELEASES: Release[] = [
	{
		version: '0.11.0',
		date: '2026-12-23',
		items: [
			'Werkzeuge merken sich ihre Werte, wenn sie dafür gebaut sind. Gespeichert wird nur in deinem Browser.',
			'Gespeicherte Daten kannst du unter der Liste oder beim Lesen löschen.',
			'Neuladen führt in mehr Handbüchern an dieselbe Stelle zurück.'
		]
	},
	{
		version: '0.10.0',
		date: '2026-12-23',
		items: ['Portal und Verwaltung können jetzt unter derselben Adresse liegen.']
	},
	{
		version: '0.9.0',
		date: '2026-12-23',
		items: [
			'Inhalte haben jetzt lesbare Adressen, zum Beispiel /shell-handbuch/. Alte Links gehen weiter.',
			'Die Adresse merkt sich, wo du im Handbuch bist. Neuladen und Lesezeichen führen genau dorthin.',
			'Beim Lesen gibt es einen Knopf zum Drucken.',
			'In der Verwaltung lässt sich der Name in der Adresse selbst eintragen.'
		]
	},
	{
		version: '0.8.0',
		date: '2026-12-23',
		items: [
			'In der Verwaltung sind Titel und Beschreibung beim Hochladen schon vorgeschlagen, soweit die Datei sie nennt.',
			'Auch beim Eintragen eines Links kommt ein Vorschlag, wenn die Seite im Internet erreichbar ist.'
		]
	},
	{
		version: '0.7.1',
		date: '2026-12-23',
		items: ['In der Liste öffnet jetzt ein Klick irgendwo in die Zeile den Inhalt.']
	},
	{
		version: '0.7.0',
		date: '2026-12-23',
		items: [
			'Farbe und Kürzel zeigen jetzt die Art: [HB] Handbuch, [WZ] Werkzeug, [DO] Doku, [↗] Link.',
			'Die Liste ist kompakter, es passt mehr auf den Bildschirm.',
			'Statt der Filter gibt es oben einen Umschalter: A–Z oder Neueste.',
			'Am Handy bleibt die Suche beim Scrollen stehen.'
		]
	},
	{
		version: '0.6.0',
		date: '2026-12-23',
		items: [
			'In der Liste stehen jetzt auch Links auf andere Seiten. Sie öffnen in einem neuen Tab.',
			'In der Verwaltung trägst du sie mit „Link eintragen“ ein.'
		]
	},
	{
		version: '0.5.0',
		date: '2026-12-23',
		items: [
			'Alle Inhalte lassen sich jede Nacht verschlüsselt sichern.',
			'Die Verwaltung warnt, wenn eine Sicherung fehlt oder gescheitert ist.'
		]
	},
	{
		version: '0.4.0',
		date: '2026-12-23',
		items: [
			'Die Suche ist da. Sie findet auch Text mitten im Handbuch und springt direkt dorthin.',
			'Mit den Pfeiltasten gehst du durch die Liste.',
			'Ab und zu spukt es in der Liste. Abschalten kannst du das unter „Farben“.'
		]
	},
	{
		version: '0.3.0',
		date: '2026-12-23',
		items: [
			'Das Portal zeigt jetzt alle Handbücher, Werkzeuge und Dokus.',
			'Du kannst direkt im Portal lesen oder jeden Inhalt als eigene Seite öffnen.',
			'Links auf fremde Seiten stehen unter dem Inhalt, zum Kopieren.',
			'Acht Farbschemas, zu finden oben rechts unter „Farben“.'
		]
	},
	{
		version: '0.2.0',
		date: '2026-12-23',
		items: [
			'Die Verwaltung ist da: Inhalte hochladen, in Ordner legen, ersetzen und zurückholen.',
			'Vor dem Veröffentlichen zeigt eine Prüfung, was in der Datei nicht stimmt.',
			'Gelöschtes bleibt 30 Tage im Papierkorb.'
		]
	},
	{
		version: '0.1.1',
		date: '2026-12-23',
		items: ['Inhalte laufen strenger abgeschottet. Links auf fremde Internetseiten sind gesperrt.']
	},
	{
		version: '0.1.0',
		date: '2026-12-22',
		items: [
			'Das Portal ist da, noch ohne Inhalte.',
			'Unten rechts steht immer die Version, die gerade läuft.'
		]
	}
];
