<script setup lang="ts">
/**
 * ColorField — an editable colour field accepting hex (#rgb / #rrggbb), rgb()/
 * rgba(), or hsl()/hsla(). Commits on blur/Enter via parseColor; invalid input
 * is rejected non-destructively (flashes red, reverts to the last valid value).
 * Stays in sync when the value changes elsewhere (picker, preset, shade strip).
 */
import { ref, watch } from 'vue';
import { parseColor, normalizeHex } from '~/lib/color-format';

const props = defineProps<{
	value: string;
	label: string;
}>();

const emit = defineEmits<{ commit: [hex: string] }>();

const draft = ref(props.value);
const invalid = ref(false);

watch(
	() => props.value,
	(v) => {
		draft.value = v;
		invalid.value = false;
	},
);

function commit() {
	const parsed = parseColor(draft.value);
	if (!parsed) {
		invalid.value = true;
		draft.value = props.value; // revert — never mutate state on bad input
		return;
	}
	invalid.value = false;
	draft.value = parsed;
	if (normalizeHex(parsed) !== normalizeHex(props.value)) {
		emit('commit', parsed);
	}
}
</script>

<template>
	<input
		v-model="draft"
		type="text"
		spellcheck="false"
		class="color-field"
		:class="{ 'color-field--invalid': invalid }"
		:aria-label="`${label} colour value — accepts hex, rgb(), or hsl()`"
		:aria-invalid="invalid"
		@blur="commit"
		@keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
		@keydown.esc="draft = value; invalid = false; ($event.target as HTMLInputElement).blur()"
	/>
</template>

<style scoped>
.color-field {
	width: 120px;
	border: none;
	background: transparent;
	text-align: right;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 11px;
	text-transform: uppercase;
	letter-spacing: -0.01em;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.4);
	outline: none;
	transition: color 0.15s;
}

.color-field:focus {
	color: rgba(0, 0, 0, 0.8);
}

.color-field--invalid {
	color: #ef4444;
}
</style>
