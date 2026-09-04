<script setup lang="ts">
/**
 * Stepper — a tiny ◄ / ► nudge button pair's single button. Monochrome, hairline,
 * disabled state dims it. Used by the camera cockpit's axis steppers.
 */
defineProps<{
	label: string;
	disabled?: boolean;
}>();

const emit = defineEmits<{ click: [] }>();
</script>

<template>
	<button
		type="button"
		class="stepper"
		:aria-label="label"
		:disabled="disabled"
		@click="emit('click')"
	>
		<slot />
	</button>
</template>

<style scoped>
.stepper {
	display: grid;
	place-items: center;
	width: 20px;
	height: 20px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 6px;
	background: transparent;
	font-size: 9px;
	color: rgba(0, 0, 0, 0.45);
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.stepper:hover:not(:disabled) {
	border-color: rgba(0, 0, 0, 0.4);
	color: #000;
}

.stepper:disabled {
	cursor: not-allowed;
	opacity: 0.3;
}
</style>
