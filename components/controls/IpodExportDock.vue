<script setup lang="ts">
/**
 * IpodExportDock — the capture surface for the /3d now-playing stage.
 *
 * Faithful to the original: a white card in the cockpit's monochrome hairline
 * language. Three capture classes — a seamless MP4 clip of the composed camera
 * move, two high-res PNG stills (Hero 3/4 + dead-on Front), and a binary glTF
 * of the live device graph. A playhead sits above the buttons: pick a move, scrub
 * or play it LIVE in the viewport, then export the exact loop you see (WYSIWYG).
 *
 * The now-playing screen is baked onto the device at capture. The capture pipeline
 * itself lands in Task #8 — here the export buttons flip job state + surface a
 * notice, keeping the dock/veil choreography faithful while staying interactive.
 *
 * Reads + writes the Pinia store directly (no dispatch props).
 */
import { computed } from 'vue';
import { useIpodStore, type ExportAspect, type ExportQuality } from '~/stores/ipod';
import {
	CAMERA_MOVES,
	MOVE_CYCLE_SECONDS,
	cyclesForDuration,
	type LoopStyle,
} from '~/lib/camera';
import CockpitHeader from './CockpitHeader.vue';
import SegmentedButton from './SegmentedButton.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

// ── Option catalogues (faithful to the original) ─────────────────────────────────
const ASPECTS = [
	{ id: 'story', label: '9:16' },
	{ id: 'portrait', label: '4:5' },
	{ id: 'square', label: '1:1' },
] as const;

const QUALITIES = [
	{ id: 'standard', label: 'Standard' },
	{ id: 'pro', label: 'Pro' },
	{ id: 'cinema', label: 'Cinema' },
] as const;

const LOOP_STYLES = [
	{ id: 'loop', label: 'Loop' },
	{ id: 'boomerang', label: 'Boomerang' },
	{ id: 'hold', label: 'Hold' },
] as const;

const SPEED_STOPS = [0.5, 0.75, 1, 1.5, 2] as const;

const MIN_DURATION = 2;
const MAX_DURATION = 180;

// ── Derived spec ──────────────────────────────────────────────────────────────────
const move = computed(
	() => CAMERA_MOVES.find((m) => m.id === store.export.previewMove) ?? CAMERA_MOVES[0],
);
const hold = computed(() => store.export.loopStyle === 'hold');
const cycles = computed(() =>
	cyclesForDuration(
		store.export.previewMove,
		store.export.durationSec,
		store.export.speed,
		store.export.loopStyle,
	),
);
const elapsed = computed(() => store.exportRuntime.t * store.export.durationSec);
const clipHint = computed(() =>
	hold.value ? 'no motion' : `${cycles.value}× · ${move.value.label}`,
);
const busy = computed(() => store.exportRuntime.state !== 'idle');

const moveHint = computed(() => {
	const seconds = MOVE_CYCLE_SECONDS[store.export.previewMove];
	return hold.value ? 'still' : `${cycles.value}× · one cycle ≈ ${seconds}s`;
});

function onScrub(e: Event) {
	store.setPreviewT(Number((e.target as HTMLInputElement).value) / 1000);
}

async function exportClip() {
	await store.beginExport('clip');
	store.pushExportRecord({
		title: `${move.value.label} clip`,
		move: move.value.label,
		aspect: store.export.aspect,
		duration: store.export.durationSec,
	});
}

async function exportPng() {
	await store.beginExport('png');
}

async function exportGlb() {
	await store.beginExport('glb');
}
</script>

<template>
	<div class="dock">
		<CockpitHeader :index="index" title="Export" />

		<!-- Presets — aspect · quality · length -->
		<div class="body body--presets">
			<div class="row">
				<span class="mini-label">Aspect</span>
				<SegmentedButton
					:options="ASPECTS"
					:model-value="store.export.aspect"
					@update:model-value="store.setAspect($event as ExportAspect)"
				/>
			</div>
			<div class="row">
				<span class="mini-label">Quality</span>
				<SegmentedButton
					:options="QUALITIES"
					:model-value="store.export.quality"
					@update:model-value="store.setQuality($event as ExportQuality)"
				/>
			</div>
			<div class="length">
				<div class="length-head">
					<span class="mini-label">Clip length</span>
					<span class="length-readout">{{ store.export.durationSec }}s</span>
				</div>
				<input
					class="slider"
					type="range"
					:min="MIN_DURATION"
					:max="MAX_DURATION"
					:step="1"
					:value="store.export.durationSec"
					:disabled="busy"
					aria-label="Clip length (seconds)"
					@input="store.setDurationSec(Number(($event.target as HTMLInputElement).value))"
				/>
			</div>
		</div>

		<!-- Preview — live transport -->
		<div class="body body--preview">
			<div class="row">
				<span class="mini-label">Preview</span>
				<span class="preview-hint">{{ moveHint }}</span>
			</div>

			<SegmentedButton
				:options="LOOP_STYLES"
				:model-value="store.export.loopStyle"
				@update:model-value="store.setLoopStyle($event as LoopStyle)"
			/>

			<!-- Move picker -->
			<div class="picker" :class="{ 'picker--dimmed': busy || hold }">
				<button
					v-for="m in CAMERA_MOVES"
					:key="m.id"
					type="button"
					class="pick"
					:class="{ 'pick--active': m.id === store.export.previewMove }"
					:disabled="busy || hold"
					:title="m.hint"
					@click="store.setPreviewMove(m.id)"
				>
					{{ m.label }}
				</button>
			</div>

			<!-- Speed -->
			<div class="row">
				<span class="mini-label">Speed</span>
				<div class="speeds" :class="{ 'speeds--dimmed': busy || hold }">
					<button
						v-for="s in SPEED_STOPS"
						:key="s"
						type="button"
						class="speed"
						:class="{ 'speed--active': s === store.export.speed }"
						:disabled="busy || hold"
						@click="store.setSpeed(s)"
					>
						{{ s }}×
					</button>
				</div>
			</div>

			<!-- Transport -->
			<div class="transport">
				<button
					type="button"
					class="transport-btn"
					:disabled="busy"
					:aria-label="store.exportRuntime.playing ? 'Pause preview' : 'Play preview'"
					@click="store.togglePreviewPlaying()"
				>
					<svg v-if="!store.exportRuntime.playing" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
						<path d="M8 5v14l11-7z" />
					</svg>
					<svg v-else width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
						<path d="M6 5h4v14H6zM14 5h4v14h-4z" />
					</svg>
				</button>
				<input
					class="slider"
					type="range"
					min="0"
					max="1000"
					step="1"
					:value="Math.round(store.exportRuntime.t * 1000)"
					:disabled="busy"
					aria-label="Scrub preview"
					@input="onScrub"
				/>
				<button
					type="button"
					class="transport-btn"
					:disabled="busy"
					aria-label="Reset playhead"
					@click="store.resetPlayhead()"
				>
					<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M3 12a9 9 0 1 0 3-6.7" />
						<path d="M3 4v4h4" />
					</svg>
				</button>
			</div>
			<div class="time-readout">{{ elapsed.toFixed(1) }}s / {{ store.export.durationSec }}s</div>
		</div>

		<!-- Export actions -->
		<div class="body body--actions">
			<button
				type="button"
				class="dock-btn"
				:class="{ 'dock-btn--busy': store.exportRuntime.state === 'clip' }"
				:disabled="busy"
				@click="exportClip"
			>
				<span>{{ store.exportRuntime.state === 'clip' ? 'Capturing…' : 'Export clip' }}</span>
				<span class="dock-btn-hint">{{ store.export.durationSec }}s · {{ clipHint }}</span>
			</button>
			<button
				type="button"
				class="dock-btn"
				:class="{ 'dock-btn--busy': store.exportRuntime.state === 'png' }"
				:disabled="busy"
				@click="exportPng"
			>
				<span>{{ store.exportRuntime.state === 'png' ? 'Capturing…' : 'Still · Hero' }}</span>
				<span class="dock-btn-hint">3/4 still</span>
			</button>
			<button
				type="button"
				class="dock-btn"
				:disabled="busy"
				@click="exportPng"
			>
				<span>Still · Front</span>
				<span class="dock-btn-hint">Front still</span>
			</button>
			<button
				type="button"
				class="dock-btn"
				:class="{ 'dock-btn--busy': store.exportRuntime.state === 'glb' }"
				:disabled="busy"
				@click="exportGlb"
			>
				<span>{{ store.exportRuntime.state === 'glb' ? 'Capturing…' : '3D Model · GLB' }}</span>
				<span class="dock-btn-hint">glTF binary</span>
			</button>
		</div>

		<!-- Recent Exports -->
		<details v-if="store.exportRuntime.history.length" class="recent">
			<summary class="recent-summary">
				<span class="recent-left">
					<span class="recent-caret">›</span>
					<span class="mini-label">Recent Exports</span>
					<span class="recent-count">{{ store.exportRuntime.history.length }}</span>
				</span>
				<span class="recent-res">1080p</span>
			</summary>
			<div class="recent-list">
				<div
					v-for="record in store.exportRuntime.history"
					:key="record.id"
					class="recent-item"
				>
					<div class="recent-thumb">
						<span class="recent-thumb-tag">mp4</span>
					</div>
					<div class="recent-meta">
						<span class="recent-title">{{ record.title }}</span>
						<span class="recent-sub">
							{{ record.move }} · {{ record.aspect }} · {{ record.duration }}s
						</span>
					</div>
					<button type="button" class="recent-view">View</button>
				</div>
			</div>
		</details>

		<p class="footnote">
			Stills export as PNG, clips as seamless MP4 up to 60s, and the device as a
			.glb 3D model. The now-playing screen is baked on at capture.
		</p>
	</div>
</template>

<style scoped>
.dock {
	pointer-events: auto;
	width: 100%;
	user-select: none;
	border-radius: 16px;
	border: 1px solid rgba(0, 0, 0, 0.09);
	background: rgba(255, 255, 255, 0.95);
	backdrop-filter: blur(8px);
}

/* Shared mini-label — tracked-uppercase, the cockpit's annotation voice. */
.mini-label {
	font-size: 9px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.18em;
	color: rgba(0, 0, 0, 0.35);
}

.body {
	display: flex;
	flex-direction: column;
	gap: 10px;
	border-bottom: 1px solid rgba(0, 0, 0, 0.06);
	padding: 14px 16px;
}

.body--presets {
	gap: 12px;
}

.row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
}

/* Clip length slider */
.length {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.length-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.length-readout {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 12px;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.6);
}

.slider {
	height: 6px;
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
	border-radius: 9999px;
	background: #000;
}

.slider::-moz-range-thumb {
	width: 14px;
	height: 14px;
	border: none;
	border-radius: 9999px;
	background: #000;
}

.slider:disabled {
	cursor: not-allowed;
	opacity: 0.4;
}

/* Preview transport */
.body--preview {
	gap: 10px;
}

.preview-hint {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10px;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: rgba(0, 0, 0, 0.35);
}

.picker {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 4px;
	border-radius: 8px;
	background: rgba(0, 0, 0, 0.04);
	padding: 2px;
}

.picker--dimmed {
	opacity: 0.4;
}

.pick {
	border: none;
	border-radius: 7px;
	padding: 6px 10px;
	background: transparent;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.45);
	cursor: pointer;
	transition: color 0.15s, background-color 0.15s;
}

.pick:hover {
	color: rgba(0, 0, 0, 0.7);
}

.pick:disabled {
	cursor: not-allowed;
}

.pick--active {
	background: #fff;
	color: #000;
	box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.speeds {
	display: flex;
	gap: 4px;
	border-radius: 8px;
	background: rgba(0, 0, 0, 0.04);
	padding: 2px;
}

.speeds--dimmed {
	opacity: 0.4;
}

.speed {
	border: none;
	border-radius: 7px;
	padding: 6px 8px;
	background: transparent;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10px;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.45);
	cursor: pointer;
	transition: color 0.15s, background-color 0.15s;
}

.speed:hover {
	color: rgba(0, 0, 0, 0.7);
}

.speed:disabled {
	cursor: not-allowed;
}

.speed--active {
	background: #fff;
	color: #000;
	box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.transport {
	display: flex;
	align-items: center;
	gap: 10px;
}

.transport-btn {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	width: 32px;
	height: 32px;
	border-radius: 9999px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	background: transparent;
	color: rgba(0, 0, 0, 0.7);
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.transport-btn:hover {
	border-color: rgba(0, 0, 0, 0.4);
	color: #000;
}

.transport-btn:disabled {
	cursor: not-allowed;
	opacity: 0.4;
}

.time-readout {
	text-align: right;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11px;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.45);
}

/* Export action buttons */
.body--actions {
	gap: 8px;
}

.dock-btn {
	display: flex;
	align-items: center;
	justify-content: space-between;
	border-radius: 8px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	padding: 10px 14px;
	background: transparent;
	text-align: left;
	font-size: 12.5px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.7);
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.dock-btn:hover {
	border-color: rgba(0, 0, 0, 0.4);
	color: #000;
}

.dock-btn:disabled {
	cursor: not-allowed;
	opacity: 0.4;
}

.dock-btn--busy {
	border-color: rgba(0, 0, 0, 0.8);
	color: #000;
}

.dock-btn-hint {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10px;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: rgba(0, 0, 0, 0.35);
}

/* Recent Exports */
.recent {
	border-top: 1px solid rgba(0, 0, 0, 0.06);
}

.recent-summary {
	display: flex;
	cursor: pointer;
	list-style: none;
	align-items: center;
	justify-content: space-between;
	padding: 14px 16px;
}

.recent-summary::-webkit-details-marker {
	display: none;
}

.recent-left {
	display: flex;
	align-items: center;
	gap: 6px;
}

.recent-caret {
	font-size: 9px;
	line-height: 1;
	color: rgba(0, 0, 0, 0.3);
	transition: transform 0.3s;
}

.recent[open] .recent-caret {
	transform: rotate(90deg);
}

.recent-count {
	font-size: 10px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.3);
}

.recent-res {
	font-size: 10px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.35);
}

.recent-list {
	display: flex;
	flex-direction: column;
	gap: 6px;
	padding: 0 16px 14px;
}

.recent-item {
	display: flex;
	align-items: center;
	gap: 10px;
	border-radius: 8px;
	background: rgba(0, 0, 0, 0.03);
	padding: 8px 12px;
	transition: background-color 0.15s;
}

.recent-item:hover {
	background: rgba(0, 0, 0, 0.06);
}

.recent-thumb {
	display: grid;
	flex-shrink: 0;
	place-items: center;
	width: 36px;
	height: 36px;
	overflow: hidden;
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.08);
	background: #fafafa;
}

.recent-thumb-tag {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 7px;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: rgba(0, 0, 0, 0.2);
}

.recent-meta {
	display: flex;
	flex: 1;
	min-width: 0;
	flex-direction: column;
}

.recent-title {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font-size: 11px;
	font-weight: 600;
	color: rgba(0, 0, 0, 0.75);
}

.recent-sub {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 9px;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: rgba(0, 0, 0, 0.4);
}

.recent-view {
	flex-shrink: 0;
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	padding: 6px 10px;
	background: #fff;
	font-size: 10px;
	font-weight: 700;
	text-transform: uppercase;
	letter-spacing: 0.1em;
	color: rgba(0, 0, 0, 0.6);
	cursor: pointer;
}

.footnote {
	border-top: 1px solid rgba(0, 0, 0, 0.06);
	padding: 10px 16px;
	font-size: 10px;
	line-height: 1.5;
	color: rgba(0, 0, 0, 0.35);
}
</style>
