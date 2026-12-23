import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
	check,
	explain,
	list,
	MAX_AGE,
	readStatus,
	restore,
	run
} from './src/lib/server/backup/backup.ts';
import { MIN_PASSWORD } from './src/lib/server/backup/crypt.ts';

/**
 * Backup service (docker-compose.yml, service "sicherung"):
 *   node backup.ts                    waits and makes a backup every day
 *   node backup.ts jetzt              one now
 *   node backup.ts liste              which ones are there
 *   node backup.ts pruefen [Datei]    reads one completely, without changing anything
 *   node backup.ts zurueck <Datei>    puts it in place, the app must be stopped
 *   node backup.ts gesund             for the health check
 */
const dataDir = process.env.DATA_DIR || '/data';
const backupDir = process.env.BACKUP_DIR || '/sicherung';
const [command = 'dienst', file] = process.argv.slice(2);

function fail(text: string): never {
	console.error(text);
	process.exit(1);
}
function password(): string {
	const path = process.env.BACKUP_PASSWORT_DATEI;
	const value = path ? readFileSync(path, 'utf8').trim() : (process.env.BACKUP_PASSWORT ?? '');
	if (!value)
		fail('BACKUP_PASSWORT fehlt. Ohne Passwort wird nicht gesichert (docs/inbetriebnahme.md).');
	if (value.length < MIN_PASSWORD)
		fail(`BACKUP_PASSWORT braucht mindestens ${MIN_PASSWORD} Zeichen.`);
	return value;
}
function chosen(): string {
	const name = file ? basename(file) : list(backupDir)[0];
	if (!name) fail('Es gibt noch keine Sicherung.');
	const path = join(backupDir, name);
	if (!existsSync(path)) fail(`${name} gibt es nicht. Vorhanden:\n${list(backupDir).join('\n')}`);
	return path;
}
/** German date and time as "2026-12-23 03:15", so that texts compare like times */
const german = (at: Date): string =>
	new Intl.DateTimeFormat('sv-SE', {
		timeZone: 'Europe/Berlin',
		dateStyle: 'short',
		timeStyle: 'short'
	}).format(at);
async function once(): Promise<boolean> {
	const { ok, message, last } = await run(dataDir, backupDir, password());
	const text = `${new Date().toISOString()} ${ok ? 'Sicherung' : 'SICHERUNG FEHLGESCHLAGEN'}: ${message}`;
	if (ok) console.log(`${text}, ${last!.name}, ${last!.files} Dateien, ${last!.size} Byte`);
	else console.error(text);
	return ok;
}

/** The last backup worked and is at most 26 hours old */
function healthy(): boolean {
	const status = readStatus(dataDir);
	return !!status?.ok && !!status.last && Date.now() - Date.parse(status.last.at) < MAX_AGE;
}

/** Runs until the container stops */
async function service(): Promise<never> {
	if (!process.env.BACKUP_PASSWORT && !process.env.BACKUP_PASSWORT_DATEI) {
		// Not a reason to restart again and again; the app shows it, too
		console.error('BACKUP_PASSWORT fehlt: Es wird NICHT gesichert (docs/inbetriebnahme.md).');
		for (;;) await sleep(24 * 60 * 60 * 1000);
	}
	password();
	const time = process.env.BACKUP_UHRZEIT || '03:15';
	if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail('BACKUP_UHRZEIT braucht die Form 03:15.');
	console.log(`Sicherung täglich um ${time} Uhr`);
	// The app creates the database at its first start
	while (!existsSync(join(dataDir, 'extremdeer.db'))) await sleep(2000);
	let failures = 0;
	let retry = 0;
	for (;;) {
		// Due when today's time has passed and nothing was done since; also after the server was off
		const today = `${german(new Date()).slice(0, 10)} ${time}`;
		const last = readStatus(dataDir)?.at;
		const due = !last || (german(new Date()) >= today && german(new Date(last)) < today);
		if (retry ? Date.now() >= retry : due) {
			const ok = await once().catch((error) => {
				console.error(error);
				return false;
			});
			failures = ok ? 0 : failures + 1;
			// Soon again at first, then every hour
			retry = ok ? 0 : Date.now() + (failures < 4 ? 15 : 60) * 60 * 1000;
		}
		await sleep(20_000);
	}
}

process.once('SIGTERM', () => process.exit(0));
process.once('SIGINT', () => process.exit(0));

switch (command) {
	case 'dienst':
		await service();
		break;
	case 'jetzt':
		process.exit((await once()) ? 0 : 1);
		break;
	case 'liste':
		console.log(list(backupDir).join('\n') || 'Es gibt noch keine Sicherung.');
		break;
	case 'pruefen': {
		const path = chosen();
		const { files } = await check(dataDir, path, password()).catch((e) => fail(explain(e)));
		console.log(`${basename(path)} ist vollständig: ${files} Dateien und die Datenbank.`);
		break;
	}
	case 'zurueck': {
		if (!file) fail(`Welche? node backup.ts zurueck <Datei>\n${list(backupDir).join('\n')}`);
		const path = chosen();
		const { files, old } = await restore(dataDir, path, password()).catch((e) => fail(explain(e)));
		console.log(`${basename(path)} ist eingespielt: ${files} Dateien und die Datenbank.`);
		if (old)
			console.log(
				`Der Stand von vorher liegt im Volume unter ${old}. Lösche ihn, wenn alles stimmt.`
			);
		console.log('Jetzt die App starten: docker compose start app');
		break;
	}
	case 'gesund':
		process.exit(healthy() ? 0 : 1);
		break;
	default:
		fail(`Unbekannt: ${command}. Möglich: jetzt, liste, pruefen, zurueck.`);
}
