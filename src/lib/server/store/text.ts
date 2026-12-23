import { Problem } from './problem.ts';

/** Checks a text from a form: length in characters, no control characters. */
export function cleanText(
	value: unknown,
	label: string,
	{ max, required = false, lines = false }: { max: number; required?: boolean; lines?: boolean }
): string {
	const text =
		typeof value === 'string' ? value.normalize('NFC').replace(/\r\n?/g, '\n').trim() : '';
	if (required && !text) throw new Problem(`${label} fehlt.`);
	if ([...text].length > max) throw new Problem(`${label}: höchstens ${max} Zeichen.`);
	if (
		/\p{C}/u.test(
			lines
				? text.replaceAll('\n', '')
				: text.replace(/\p{Extended_Pictographic}(?:\u200d|\ufe0f)?/gu, '')
		)
	) {
		throw new Problem(`${label} enthält unsichtbare Zeichen. Tippe den Text neu ein.`);
	}
	return text;
}

/** Nothing or exactly one emoji */
export function cleanEmoji(value: unknown): string {
	const text = typeof value === 'string' ? value.trim() : '';
	if (!text) return '';
	const parts = [...new Intl.Segmenter('de', { granularity: 'grapheme' }).segment(text)];
	if (
		parts.length !== 1 ||
		text.length > 32 ||
		!/^(\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\ufe0f?\u20e3)/u.test(text)
	) {
		throw new Problem('Wähle ein einzelnes Emoji oder lass das Feld leer.');
	}
	return text;
}

/** UTF-8, or what older Windows programs write */
export function decodeText(data: Buffer): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(data);
	} catch {
		return new TextDecoder('windows-1252').decode(data);
	}
}
