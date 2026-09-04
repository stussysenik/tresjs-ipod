<script setup lang="ts">
/**
 * IpodCameraCockpit — a designer-facing readout of the live camera in studio
 * coordinates (azimuth / elevation / reach), matching the color cockpit's
 * monochrome hairline look.
 *
 * Faithful to the original's camera cockpit. Direct manipulation first: you compose
 * by dragging the canvas and this panel mirrors the pose live; the ◄► steppers are
 * for precise nudges. Save a pose to recall it one tap later.
 *
 * The pose is reactive store state (published by useStudioCamera each frame), so
 * this panel reads it directly — no polling interval needed.
 */
import { computed, ref } from 'vue';
import { useIpodStore } from '~/stores/ipod';
import CockpitHeader from './CockpitHeader.vue';
import Stepper from './Stepper.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

interface AxisDef {
	key: 'azimuth' | 'elevation' | 'reach';
	label: string;
	step: number;
	unit: string;
	digits: number;
}

const AXES: readonly AxisDef[] = [
	{ key: 'azimuth', label: 'Azimuth', step: 3, unit: '°', digits: 0 },
	{ key: 'elevation', label: 'Elevation', step: 2, unit: '°', digits: 0 },
	{ key: 'reach', label: 'Reach', step: 0.5, unit: '', digits: 1 },
] as const;

const pose = computed(() => store.camera.pose);
const locked = computed(() => store.camera.locked);
const showOrigin = computed(() => store.camera.showOrigin);

function fmt(axis: AxisDef): string {
	const v = pose.value[axis.key];
	return `${v.toFixed(axis.digits)}${axis.unit}`;
}

function nudge(axis: AxisDef, delta: number) {
	store.nudgeCamera(axis.key, delta);
}

// ── Saved poses (persisted to localStorage, session-scoped) ────────────────────
interface SavedPose {
	id: string;
	pose: { azimuth: number; elevation: number; reach: number };
}

const PRESETS_KEY = 'tresjs-ipod.camera-presets';
const presets = ref<SavedPose[]>([]);
const counter = ref(1);

function loadPresets() {
	try {
		const raw = localStorage.getItem(PRESETS_KEY);
		if (raw) {
			const parsed = JSON.parse(raw) as SavedPose[];
			presets.value = parsed;
			counter.value = parsed.length + 1;
		}
	} catch {
		// ignore malformed storage
	}
}

function persist(next: SavedPose[]) {
	presets.value = next;
	try {
		localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
	} catch {
		// ignore quota / private-mode failures
	}
}

function savePose() {
	const p = pose.value;
	persist([...presets.value, { id: `P${counter.value++}`, pose: { azimuth: p.azimuth, elevation: p.elevation, reach: p.reach } }]);
}

function recallPose(p: SavedPose['pose']) {
	store.setCameraGoal({ azimuth: p.azimuth, elevation: p.elevation, reach: p.reach });
}

function removePose(id: string) {
	persist(presets.value.filter((p) => p.id !== id));
}

loadPresets();
</script>

<template>
	<div class="cockpit">
		<CockpitHeader :index="props.index" title="Camera">
			<template #right>
				<button
					type="button"
					class="lock-btn"
					:class="{ 'lock-btn--on': locked }"
					:aria-pressed="locked"
					:title="locked ? 'Unlock to recompose' : 'Lock this perspective for exports'"
					@click="store.toggleCameraLocked()"
				>
					<span aria-hidden>{{ locked ? '🔒' : '🔓' }}</span>
					{{ locked ? 'Locked' : 'Lock' }}
				</button>
			</template>
		</CockpitHeader>

		{/* Studio-coordinate axes */}
		<div class="axes">
			<div v-for="axis in AXES" :key="axis.key" class="axis-row">
				<span class="axis-label">{{ axis.label }}</span>
				<span class="axis-controls">
					<span class="axis-value">{{ fmt(axis) }}</span>
					<Stepper :label="`${axis.label} down`" :disabled="locked" @click="nudge(axis, -axis.step)">◄</Stepper>
					<Stepper :label="`${axis.label} up`" :disabled="locked" @click="nudge(axis, axis.step)">►</Stepper>
				</span>
			</div>
		</div>

		{/* Home + origin */}
		<div class="actions">
			<button type="button" class="text-btn" :disabled="locked" title="Snap the camera back to the default framing" @click="store.setCameraFocus('product')">
				<span aria-hidden>⌂</span> Home
			</button>
			<button
				type="button"
				class="chip"
				:class="{ 'chip--on': showOrigin }"
				:aria-pressed="showOrigin"
				title="Show a centre crosshair to compose against the origin"
				@click="store.toggleShowOrigin()"
			>
				<span aria-hidden>✛</span> Origin
			</button>
		</div>

		{/* Saved poses */}
		<div class="actions">
			<button type="button" class="text-btn" :disabled="locked" @click="savePose">Save pose</button>
			<div v-if="presets.length" class="presets">
				<button
					v-for="p in presets"
					:key="p.id"
					type="button"
					class="preset-chip"
					:title="`az ${p.pose.azimuth.toFixed(0)}° · el ${p.pose.elevation.toFixed(0)}° · r ${p.pose.reach.toFixed(1)}`"
					@click="recallPose(p.pose)"
					@contextmenu.prevent="removePose(p.id)"
				>
					{{ p.id }}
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

.lock-btn {
	display: flex;
	align-items: center;
	gap: 4px;
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	padding: 2px 6px;
	font-size: 9px;
	font-weight: 500;
	text-transform: uppercase;
	letter-spacing: 0.12em;
	color: rgba(0, 0, 0, 0.4);
	background: transparent;
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.lock-btn:hover {
	border-color: rgba(0, 0, 0, 0.4);
	color: #000;
}

.lock-btn--on {
	border-color: rgba(0, 0, 0, 0.8);
	background: #000;
	color: #fff;
}

.lock-btn--on:hover {
	color: #fff;
}

.axes {
	padding: 0.5rem 0.875rem;
}

.axis-row {
	display: flex;
	height: 32px;
	align-items: center;
	justify-content: space-between;
}

.axis-label {
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
}

.axis-controls {
	display: flex;
	align-items: center;
	gap: 8px;
}

.axis-value {
	width: 48px;
	text-align: right;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 10px;
	text-transform: uppercase;
	letter-spacing: -0.01em;
	color: rgba(0, 0, 0, 0.45);
}

.actions {
	display: flex;
	align-items: center;
	gap: 8px;
	border-top: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.625rem 0.875rem;
}

.text-btn {
	display: flex;
	align-items: center;
	gap: 4px;
	border: none;
	background: transparent;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	cursor: pointer;
	transition: color 0.15s;
}

.text-btn:hover:not(:disabled) {
	color: #000;
}

.text-btn:disabled {
	cursor: not-allowed;
	opacity: 0.4;
}

.chip {
	margin-left: auto;
	display: flex;
	align-items: center;
	gap: 4px;
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	padding: 2px 6px;
	font-size: 9px;
	font-weight: 500;
	text-transform: uppercase;
	letter-spacing: 0.12em;
	color: rgba(0, 0, 0, 0.4);
	background: transparent;
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.chip:hover {
	border-color: rgba(0, 0, 0, 0.4);
	color: #000;
}

.chip--on {
	border-color: rgba(0, 0, 0, 0.8);
	background: #000;
	color: #fff;
}

.chip--on:hover {
	color: #fff;
}

.presets {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: 4px;
	flex: 1;
}

.preset-chip {
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	padding: 2px 6px;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 9px;
	color: rgba(0, 0, 0, 0.55);
	background: transparent;
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.preset-chip:hover {
	border-color: rgba(0, 0, 0, 0.4);
	color: #000;
}
</style>
