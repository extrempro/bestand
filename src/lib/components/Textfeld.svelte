<!--
	Textarea whose value survives hydration.
	A textarea with server-rendered content is reset by Svelte while hydrating, so text typed or
	scanned on a slow device before the page became interactive was lost. bind:value keeps the
	value the field already has and still renders `wert` on the server.
-->
<script lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	let {
		wert = '',
		...rest
	}: { wert?: string | null } & Omit<
		HTMLTextareaAttributes,
		'value' | 'defaultValue' | 'innerHTML' | 'textContent'
	> = $props();
	// Derive the text first: value only resets when the server text really changes, not when the
	// surrounding data object is replaced (e.g. after another form on the page was saved).
	const ausServer = $derived(wert ?? '');
	let value = $derived(ausServer);
</script>

<!-- defaultValue makes a form reset return to the server text instead of an empty field -->
<textarea {...rest} defaultValue={ausServer} bind:value></textarea>
