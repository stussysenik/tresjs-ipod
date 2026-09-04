<script setup lang="ts">
/**
 * ShadeStrip — a row of deterministic harmonious shades for one part. Tapping a
 * chip sets only that part (the parent dispatches). The active shade gets a ring.
 * Faithful to the original's per-part shade strips beneath each color row.
 */
defineProps<{
	shades: string[];
	current: string;
	label: string;
}>();

const emit = defineEmits<{ pick: [hex: string] }>();

function sameColor(a: string, b: string): boolean {
	return a.trim().toLowerCase() === b.trim().toLowerCase();
}
</script>

<template>
	<div class="shade-strip" role="group" :aria-label="`${label} related shades`">
		<button
			v-for="shade in shades"
			:key="shade"
			type="button"
			class="shade-chip"
			:class="{ 'shade-chip--active': sameColor(shade, current) }"
			:aria-pressed="sameColor(shade, current)"
			:title="`${label} related shade ${shade}`"
			:aria-label="`${label} related shade ${shade}`"
			:style="{ backgroundColor: shade }"
			@click="emit('pick', shade)"
		/>
	</div>
</template>

<style scoped>
.shade-strip {
	display: flex;
	gap: 4px;
	margin-top: 6px;
}

.shade-chip {
	flex: 1;
	height: 14px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 3px;
	cursor: pointer;
	transition: transform 0.15s;
}

.shade-chip:hover {
	transform: scaleY(1.5);
}

.shade-chip--active {
	border-color: rgba(0, 0, 0, 0.7);
	box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
}
</style>
