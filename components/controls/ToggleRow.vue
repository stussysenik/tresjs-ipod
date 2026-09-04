<script setup lang="ts">
/**
 * ToggleRow — a label + hint on the left, a minimal monochrome switch on the
 * right. The whole row is the hit target (aria-pressed). Used by the Studio
 * cockpit's strip of toggles (lock, marquee, ports, touch).
 */
const props = defineProps<{
	label: string;
	hint: string;
	modelValue: boolean;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

function toggle() {
	emit('update:modelValue', !props.modelValue);
}
</script>

<template>
	<button
		type="button"
		class="toggle-row"
		:aria-pressed="modelValue"
		@click="toggle"
	>
		<span class="toggle-text">
			<span class="toggle-label">{{ label }}</span>
			<span class="toggle-hint">{{ hint }}</span>
		</span>
		<span class="switch" :class="{ 'switch--on': modelValue }">
			<span class="switch-knob" />
		</span>
	</button>
</template>

<style scoped>
.toggle-row {
	display: flex;
	width: 100%;
	align-items: center;
	justify-content: space-between;
	border: none;
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
	background: transparent;
	padding: 0.625rem 0.875rem;
	text-align: left;
	cursor: pointer;
}

.toggle-row:last-child {
	border-bottom: none;
}

.toggle-text {
	display: flex;
	flex-direction: column;
}

.toggle-label {
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.7);
}

.toggle-hint {
	font-size: 9px;
	color: rgba(0, 0, 0, 0.3);
}

/* Minimal iOS-style switch in the cockpit's monochrome palette. */
.switch {
	position: relative;
	flex-shrink: 0;
	width: 30px;
	height: 18px;
	border-radius: 9999px;
	background: rgba(0, 0, 0, 0.15);
	transition: background-color 0.3s;
}

.switch--on {
	background: #000;
}

.switch-knob {
	position: absolute;
	top: 2px;
	left: 2px;
	width: 14px;
	height: 14px;
	border-radius: 9999px;
	background: #fff;
	box-shadow: 0 1px 2px rgba(0, 0, 0, 0.15);
	transition: transform 0.3s;
}

.switch--on .switch-knob {
	transform: translateX(14px);
}
</style>
