<!--
	Textarea whose value survives hydration.
	A textarea with server-rendered content is reset by Svelte while hydrating, so text typed or
	scanned on a slow device before the page became interactive was lost. bind:value keeps the
	value the field already has and still renders `wert` on the server.
-->
<script lang="ts">
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	let { wert = '', ...rest }: { wert?: string | null } & Omit<HTMLTextareaAttributes, 'value'> =
		$props();
	let value = $derived(wert ?? '');
</script>

<textarea {...rest} bind:value></textarea>
