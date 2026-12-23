<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { placePath } from '#lib/address.ts';
	import { forget, frameName, hasKept, Keeper } from '#lib/client/kept.ts';
	import { readPlace, throttled, type Place } from '#lib/client/place.ts';
	import { scheme } from '#lib/client/scheme.svelte.ts';
	import { SCHEME_KEY, type Scheme } from '#lib/schemes.ts';

	let {
		data,
		full = false,
		kept = $bindable(false),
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
		/** The content has stored something in this browser */
		kept?: boolean;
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
	/** The frame is made in the browser: What the content stored has to be in its name by then */
	let name = $state<string>();
	/** Counts how often the content was started anew */
	let round = $state(0);
	let keeper: Keeper | undefined;
	const begin = () => {
		name = frameName(data.item.key);
		kept = hasKept(data.item.key);
	};
	/** Deletes what the content stored and starts it anew, so that it notices */
	export function reset() {
		keeper?.write();
		forget(data.item.key);
		begin();
		round++;
	}
	export const print = () => tell({ type: 'print' });

	/** Name of the first page; only the content itself knows it */
	let start: string | null = null;
	/** Behind the # of our own address. The server never sees it, so it follows later */
	let anchor = '';
	const KEY = 'stelle';
	/** Only a reload goes back to where one was scrolled; a link starts at its place */
	let remembered: { at: string; part?: string; y: number } | null = null;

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
		if (remembered?.at === base + next.path)
			tell({ type: 'scroll', at: remembered.part, y: remembered.y });
		remembered = null;
	}, PAUSE);
	const scrolled = throttled(({ part, y }: { part: string; y: number }) => {
		try {
			sessionStorage.setItem(KEY, JSON.stringify({ at: base + place.path, part, y }));
		} catch {
			// Full or blocked: then a reload starts at the top
		}
	}, PAUSE);

	function receive(event: MessageEvent) {
		if (!frame || event.source !== frame.contentWindow) return;
		const message = event.data as Record<string, unknown> | null;
		if (message?.type === 'place') {
			const said = readPlace(message.place, base, null);
			if (said) moved(said);
		} else if (message?.type === 'scroll' && typeof message.y === 'number')
			scrolled({ part: /^[\d.]{0,500}$/.exec(String(message.at))?.[0] ?? '', y: message.y });
		else if (message?.type === 'store') keeper?.take(message);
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
			tick().then(() => frame?.focus());
		}
		const { key, title } = data.item;
		keeper = new Keeper(
			{ key, title },
			() => tell({ type: 'full' }),
			() => (kept = hasKept(key))
		);
		begin();
		return () => keeper?.write();
	});

	function keydown(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
		if (event.key.toLowerCase() !== 'p') return;
		event.preventDefault();
		print();
	}
</script>

<svelte:window onmessage={receive} onkeydown={keydown} onpagehide={() => keeper?.write()} />
{#snippet content(name?: string)}<iframe
		bind:this={frame}
		{name}
		class={full ? 'full' : 'reader'}
		allow="clipboard-write"
		title={data.item.title}
		{src}
		sandbox="allow-scripts allow-forms allow-modals allow-downloads"
	></iframe>{/snippet}
{#if name !== undefined}
	{#key round}{@render content(name)}{/key}
{:else}
	<noscript>{@render content()}</noscript>
{/if}
