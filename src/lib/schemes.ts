/** Colour schemes; the colours themselves are in src/schemes.css. `bg` colours the browser bar. */
export const SCHEMES = {
	nacht: { name: 'Nacht', bg: '#0f1519', light: false },
	papier: { name: 'Papier', bg: '#f5f7f8', light: true },
	sand: { name: 'Sand', bg: '#f6efe0', light: true },
	bernstein: { name: 'Bernstein', bg: '#17110a', light: false },
	gruen: { name: 'Grün', bg: '#0b140d', light: false },
	blau: { name: 'Blau', bg: '#0d1b33', light: false },
	beere: { name: 'Beere', bg: '#221326', light: false },
	kontrast: { name: 'Kontrast', bg: '#000000', light: false }
} as const;

export type Scheme = keyof typeof SCHEMES;
export const DEFAULT_SCHEME: Scheme = 'nacht';
/** Name of the cookie and of the parameter for Markdown pages */
export const SCHEME_KEY = 'schema';

/** Only known names; everything else becomes the default */
export const toScheme = (value: unknown): Scheme =>
	typeof value === 'string' && Object.hasOwn(SCHEMES, value) ? (value as Scheme) : DEFAULT_SCHEME;
