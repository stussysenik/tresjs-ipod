<script setup lang="ts">
/**
 * IpodBatteryCockpit — battery level + mode (manual/solar).
 *
 * Faithful to the original's battery cockpit. Drives the shared store so the
 * on-device status-bar battery reflects the level/mode live. The level slider
 * writes straight to the store; mode is a segmented control.
 */
import { computed } from 'vue';
import { useIpodStore } from '~/stores/ipod';
import CockpitHeader from './CockpitHeader.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

const pct = computed(() => Math.round(store.interaction.batteryLevel * 100));

const level = computed({
	get: () => store.interaction.batteryLevel,
	set: (v: number) => store.setBatteryLevel(v),
});

const MODES = [
	{ id: 'manual', label: 'Manual' },
	{ id: 'solar', label: 'Solar' },
] as const;

const mode = computed({
	get: () => store.interaction.batteryMode,
	set: (v: string) => store.setBatteryMode(v as typeof store.interaction.batteryMode),
});
</script>

<template>
	<div class="cockpit">
		<CockpitHeader :index="props.index" title="Battery">
			<template #right>
				<span class="readout">{{ pct }}%</span>
			</template>
		</CockpitHeader>

		<div class="body">
			<input
				v-model.number="level"
				type="range"
				min="0"
				max="1"
				step="0.01"
				aria-label="Battery level"
				class="slider"
			/>
			<div class="gap" />
			<div class="modes">
				<button
					v-for="m in MODES"
					:key="m.id"
					type="button"
					class="mode"
					:class="{ 'mode--active': mode === m.id }"
					:aria-pressed="mode === m.id"
					@click="mode = m.id"
				>
					{{ m.label }}
				</button>
			</div>
		</div>
	</div>
</template>

<style scoped>
.cockpit {
	pointer-events: auto;
	width: 100%;
	user-select: none;
	border-radius: 14px;
	border: 1px solid rgba(0, 0, 0, 0.09);
	background: rgba(255, 255, 255, 0.95);
	backdrop-filter: blur(8px);
}

.readout {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 11px;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.55);
}

.body {
	display: flex;
	flex-direction: column;
	gap: 12px;
	padding: 0.75rem 0.875rem;
}

.gap {
	height: 0;
}

.slider {
	height: 4px;
	width: 100%;
	cursor: pointer;
	appearance: none;
	border-radius: 9999px;
	background: rgba(0, 0, 0, 0.1);
}

.slider::-webkit-slider-thumb {
	appearance: none;
	width: 14px;
	height: 14px;
	border-radius: 50%;
	background: #000;
	border: 2px solid #fff;
	box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15);
}

.slider::-moz-range-thumb {
	width: 14px;
	height: 14px;
	border-radius: 50%;
	background: #000;
	border: 2px solid #fff;
	box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15);
}

.modes {
	display: flex;
	gap: 6px;
}

.mode {
	flex: 1;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 8px;
	padding: 0.375rem;
	background: transparent;
	font-size: 12px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.mode:hover {
	border-color: rgba(0, 0, 0, 0.4);
	color: #000;
}

.mode--active {
	border-color: rgba(0, 0, 0, 0.8);
	color: #000;
}
</style>
