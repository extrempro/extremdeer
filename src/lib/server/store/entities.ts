/** The named characters that older programs write instead of UTF-8; case matters (Auml, auml) */
const NAMED: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	auml: 'ä',
	ouml: 'ö',
	uuml: 'ü',
	Auml: 'Ä',
	Ouml: 'Ö',
	Uuml: 'Ü',
	szlig: 'ß',
	eacute: 'é',
	egrave: 'è',
	agrave: 'à',
	ccedil: 'ç',
	euro: '€',
	sect: '§',
	copy: '©',
	reg: '®',
	trade: '™',
	deg: '°',
	middot: '·',
	bull: '•',
	hellip: '…',
	ndash: '–',
	mdash: '—',
	times: '×',
	bdquo: '„',
	ldquo: '“',
	rdquo: '”',
	sbquo: '‚',
	lsquo: '‘',
	rsquo: '’',
	laquo: '«',
	raquo: '»',
	rarr: '→',
	larr: '←',
	shy: '\u00ad'
};

export const decodeEntities = (text: string): string =>
	text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,6}));/gi, (all, dec, hex, name) => {
		if (name) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? all;
		const code = dec ? Number(dec) : parseInt(hex, 16);
		return code > 31 && code < 0x110000 && (code < 0xd800 || code > 0xdfff)
			? String.fromCodePoint(code)
			: ' ';
	});
