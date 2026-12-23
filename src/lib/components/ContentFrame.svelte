<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { placePath } from '#lib/address.ts';
	import { readPlace, throttled, type Place } from '#lib/client/place.ts';
	import { scheme } from '#lib/client/scheme.svelte.ts';
	import { SCHEME_KEY, type Scheme } from '#lib/schemes.ts';

	let {
		data,
		full = false,
		onplace
	}: {
		data: {
			content: string;
			scheme: Scheme;
			item: { key: string; title: string };
			page: string;
			anchor: string;
			markdown: boolean;
		};
		/** Nothing else on the page */
		full?: boolean;
		/** The reader went on to another page or place inside the content */
		onplace: (place: Place) => void;
	} = $props();

	let frame = $state<HTMLIFrameElement>();
	const base = $derived(`${data.content}/i/${data.item.key}/`);
	/** Where the reader is now. A new colour starts from there, not from the beginning */
	let place = $derived<Place>({ path: data.page, anchor: data.anchor });
	const address = ({ path, anchor }: Place, colours: Scheme): string => {
		const [file, hash = ''] = placePath({ path, anchor }).split('#');
		// Only Markdown changes its colours; anything else would lose its place for nothing
		const query = data.markdown ? `?${SCHEME_KEY}=${colours}` : '';
		return `${base}${file}${query}${hash && `#${hash}`}`;
	};
	const src = $derived.by(() => {
		const colours = scheme.now ?? data.scheme;
		void data.page;
		void data.anchor;
		void base;
		return address(
			untrack(() => place),
			colours
		);
	});

	const tell = (message: object) => frame?.contentWindow?.postMessage(message, '*');
	export const print = () => tell({ type: 'print' });

	/** Name of the first page; only the content itself knows it */
	let start: string | null = null;
	/** Behind the # of our own address. The server never sees it, so it follows later */
	let anchor = '';
	const KEY = 'stelle';
	/** Only a reload goes back to where one was scrolled; a link starts at its place */
	let remembered: { at: string; y: number } | null = null;

	/** Browsers limit how often an address may change, and content must not freeze the page */
	const PAUSE = 200;
	const moved = throttled((said: Place) => {
		if (!frame) return;
		if (start === null && !place.path) start = said.path;
		const next = said.path === start ? { ...said, path: '' } : said;
		if (anchor) {
			const goal = { path: said.path, anchor };
			anchor = '';
			// Replaces, so that "back" does not stop here
			frame.contentWindow?.location.replace(address(goal, scheme.now ?? data.scheme));
			if (!remembered) return;
		}
		if (next.path !== place.path || next.anchor !== place.anchor) {
			place = next;
			onplace(next);
		}
		if (remembered?.at === base + next.path) tell({ type: 'scroll', y: remembered.y });
		remembered = null;
	}, PAUSE);
	const scrolled = throttled((y: number) => {
		sessionStorage.setItem(KEY, JSON.stringify({ at: base + place.path, y }));
	}, PAUSE);

	function receive(event: MessageEvent) {
		if (!frame || event.source !== frame.contentWindow) return;
		const message = event.data as { type?: unknown; place?: unknown; y?: unknown } | null;
		if (message?.type === 'place') {
			const said = readPlace(message.place, base, null);
			if (said) moved(said);
		} else if (message?.type === 'scroll' && typeof message.y === 'number') scrolled(message.y);
	}

	onMount(() => {
		const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
		// Only for the page that was reloaded, not for the next one opened from it
		if (entry?.type === 'reload' && entry.name.split('#')[0] === location.href.split('#')[0]) {
			try {
				remembered = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
			} catch {
				remembered = null;
			}
		}
		if (full) {
			anchor = readPlace(`${new URL(base).pathname}${location.hash}`, base, null)?.anchor ?? '';
			// Keys belong to the content right away
			frame?.focus();
		}
		// It may have said so before anybody listened here
		tell({ type: 'ask' });
	});

	function keydown(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
		if (event.key.toLowerCase() !== 'p') return;
		event.preventDefault();
		print();
	}
</script>

<svelte:window onmessage={receive} onkeydown={keydown} />
<iframe
	bind:this={frame}
	class={full ? 'full' : 'reader'}
	allow="clipboard-write"
	title={data.item.title}
	{src}
	sandbox="allow-scripts allow-forms allow-modals allow-downloads"
></iframe>
