const LAST_MS = 3500;
/** How far the picture bulges */
const BULGE = 0.13;

/**
 * For three and a half seconds the page looks like an old tube monitor: it bulges, tears
 * and shows scan lines. Only a picture effect, clicks and keys go through. Returns how to stop.
 */
export function crt(app: HTMLElement): () => void {
	const width = document.documentElement.clientWidth;
	const height = innerHeight;
	const reach = (BULGE * Math.max(width, height)) / 2;

	// A picture whose red and green say how far each point moves
	const size = 160;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const context = canvas.getContext('2d');
	if (!context) return () => {};
	const image = context.createImageData(size, size);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const u = (2 * x) / (size - 1) - 1;
			const v = (2 * y) / (size - 1) - 1;
			const amount = (BULGE * (u * u + v * v)) / 2;
			const at = 4 * (y * size + x);
			image.data[at] = 127.5 * (1 + (amount * u * width) / 2 / reach);
			image.data[at + 1] = 127.5 * (1 + (amount * v * height) / 2 / reach);
			image.data[at + 3] = 255;
		}
	}
	context.putImageData(image, 0, 0);

	const box = app.getBoundingClientRect();
	const place = { x: -box.left, y: -box.top, width, height };
	const svg = <K extends keyof SVGElementTagNameMap>(
		name: K,
		attributes: Record<string, string | number>,
		...children: Element[]
	) => {
		const element = document.createElementNS('http://www.w3.org/2000/svg', name);
		for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
		element.append(...children);
		return element;
	};
	const move = { scale: 0, xChannelSelector: 'R', yChannelSelector: 'G' };
	const noise = svg('feTurbulence', {
		type: 'fractalNoise',
		baseFrequency: '0.0001 0.09',
		numOctaves: 1,
		seed: 3,
		result: 'noise'
	});
	const tear = svg('feDisplacementMap', {
		in: 'SourceGraphic',
		in2: 'lines',
		...move,
		result: 'torn'
	});
	const bulge = svg('feDisplacementMap', { in: 'torn', in2: 'map', ...move });
	const filter = svg(
		'filter',
		{
			id: 'crt',
			filterUnits: 'userSpaceOnUse',
			primitiveUnits: 'userSpaceOnUse',
			'color-interpolation-filters': 'sRGB',
			...place
		},
		noise,
		svg('feColorMatrix', {
			in: 'noise',
			type: 'matrix',
			values: '1 0 0 0 0  0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 1',
			result: 'lines'
		}),
		tear,
		svg('feImage', {
			preserveAspectRatio: 'none',
			...place,
			href: canvas.toDataURL(),
			result: 'map'
		}),
		bulge
	);
	const layer = document.createElement('div');
	layer.className = 'crt';
	layer.setAttribute('aria-hidden', 'true');
	const ground = document.createElement('div');
	ground.className = 'ground';
	const glass = document.createElement('div');
	glass.className = 'glass';
	const beam = document.createElement('i');
	glass.append(beam);
	layer.append(svg('svg', { width: 0, height: 0 }, filter), ground, glass);
	document.body.append(layer);
	app.classList.add('tube');
	app.style.filter = 'url(#crt)';

	let frame = 0;
	let start = 0;
	const end = () => {
		cancelAnimationFrame(frame);
		app.style.filter = '';
		app.classList.remove('tube');
		layer.remove();
	};
	const draw = (now: number) => {
		start ||= now;
		const f = (now - start) / LAST_MS;
		if (f >= 1) return end();
		const ramp = Math.min(1, f / 0.25, (1 - f) / 0.3);
		const strength = ramp * ramp * (3 - 2 * ramp);
		bulge.setAttribute('scale', String(2 * reach * strength * (1 + 0.12 * Math.sin(f * 16))));
		const jump = (f > 0.28 && f < 0.37) || (f > 0.58 && f < 0.66);
		tear.setAttribute('scale', String(jump ? 46 : 5 * strength));
		noise.setAttribute('seed', String(3 + Math.floor(f * 20)));
		glass.style.opacity = String(strength);
		beam.style.transform = `translateY(${f * 130 - 25}vh)`;
		frame = requestAnimationFrame(draw);
	};
	frame = requestAnimationFrame(draw);
	return end;
}
