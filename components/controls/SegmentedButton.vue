<script setup lang="ts">
/**
 * SegmentedButton — a compact segmented control. Each option is a button; the
 * active one fills black. Used for interaction mode, finish, battery mode, etc.
 *
 * The current value is the `value` field of one of the options. Emits the whole
 * option value object on pick so the parent can read `.id`.
 */
defineProps<{
	options: readonly { id: string; label: string }[];
	modelValue: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

function pick(id: string) {
	emit('update:modelValue', id);
}
</script>

<template>
	<div class="segmented">
		<button
			v-for="opt in options"
			:key="opt.id"
			type="button"
			class="segment"
			:class="{ 'segment--active': modelValue === opt.id }"
			:aria-pressed="modelValue === opt.id"
			@click="pick(opt.id)"
		>
			{{ opt.label }}
		</button>
	</div>
</template>

<style scoped>
.segmented {
	display: flex;
	gap: 4px;
}

.segment {
	flex: 1;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 8px;
	padding: 0.375rem 0.25rem;
	background: transparent;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s, background-color 0.15s;
}

.segment:hover {
	border-color: rgba(0, 0, 0, 0.25);
	color: rgba(0, 0, 0, 0.8);
}

.segment--active {
	border-color: rgba(0, 0, 0, 0.8);
	background: #000;
	color: #fff;
}
</style>
