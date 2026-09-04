<script setup lang="ts">
/**
 * IpodExportProofPanel — the guarantee made visible.
 *
 * Faithful to the original: a PURE READER of the proof cache. A hit shows the
 * anchor frame instantly with a quiet "Exact" stamp (byte-identical to what an
 * export will produce); a miss keeps the last frame dimmed with a hairline
 * "Computing…" until the background queue fills the slot. The proof is ambient,
 * not awaited — it never triggers a render.
 *
 * The proof cache itself lands in Task #8. Until then this panel renders its
 * empty/Composing state faithfully, with the docked Export action that ships from
 * the same surface that shows exactly what you'll get.
 *
 * Reads the Pinia store directly (no dispatch props).
 */
import { computed } from 'vue';
import { useIpodStore } from '~/stores/ipod';
import { CAMERA_MOVES } from '~/lib/camera';
import CockpitHeader from './CockpitHeader.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

const hold = computed(() => store.export.loopStyle === 'hold');
const fps = computed(() => {
	const q = store.export.quality;
	return q === 'cinema' ? 60 : q === 'pro' ? 30 : 24;
});
const frameCount = computed(() =>
	hold.value ? 1 : Math.max(1, Math.round(fps.value * store.export.durationSec)),
);
const moveLabel = computed(() => {
	const move = CAMERA_MOVES.find((m) => m.id === store.export.previewMove);
	return move?.label ?? 'Orbit';
});

const busy = computed(() => store.exportRuntime.state !== 'idle');

async function ship() {
	await store.beginExport('clip');
	store.pushExportRecord({
		title: `${moveLabel.value} clip`,
		move: moveLabel.value,
		aspect: store.export.aspect,
		duration: store.export.durationSec,
	});
}
</script>

<template>
	<div class="proof">
		<CockpitHeader :index="index" title="Proof" />

		<!-- The frame — the export's anchor. Empty until the cache (Task #8) fills it. -->
		<div class="frame-wrap">
			<div class="frame">
				<div class="frame-empty">Composing…</div>
				<!-- Guaranteed hit earns a quiet "exact" stamp. Hidden until cache lands. -->
			</div>
		</div>

		<!-- Export spec — aspect · quality · fps · duration · frames -->
		<div class="spec">
			<span>{{ store.export.aspect }}</span>
			<span class="dot">·</span>
			<span>{{ store.export.quality }}</span>
			<span class="dot">·</span>
			<span>{{ fps }}fps</span>
			<span class="dot">·</span>
			<span>{{ store.export.durationSec }}s</span>
			<span class="dot">·</span>
			<span>{{ hold ? 'still = whole clip' : `${frameCount} frames` }}</span>
		</div>

		<!-- Docked Export action — ship from the surface that shows what you'll get. -->
		<div class="ship-wrap">
			<button
				type="button"
				class="ship"
				:class="{ 'ship--busy': store.exportRuntime.state === 'clip' }"
				:disabled="busy"
				@click="ship"
			>
				<span>{{ store.exportRuntime.state === 'clip' ? 'Capturing…' : 'Export this proof' }}</span>
				<span class="ship-hint">{{ hold ? 'hold' : moveLabel }}</span>
			</button>
		</div>
	</div>
</template>

<style scoped>
.proof {
	pointer-events: auto;
	width: 100%;
	user-select: none;
	border-radius: 16px;
	border: 1px solid rgba(0, 0, 0, 0.09);
	background: rgba(255, 255, 255, 0.95);
	backdrop-filter: blur(8px);
}

.frame-wrap {
	padding: 14px 16px 0;
}

.frame {
	position: relative;
	aspect-ratio: 3 / 4;
	width: 100%;
	overflow: hidden;
	border-radius: 10px;
	border: 1px solid rgba(0, 0, 0, 0.06);
	background: #fafafa;
}

.frame-empty {
	display: grid;
	place-items: center;
	width: 100%;
	height: 100%;
	font-size: 10px;
	font-weight: 500;
	text-transform: uppercase;
	letter-spacing: 0.2em;
	color: rgba(0, 0, 0, 0.3);
}

.spec {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 4px 12px;
	padding: 12px 16px;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10px;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: rgba(0, 0, 0, 0.45);
}

.dot {
	color: rgba(0, 0, 0, 0.15);
}

.ship-wrap {
	padding: 0 16px 14px;
}

.ship {
	display: flex;
	align-items: center;
	justify-content: space-between;
	width: 100%;
	border-radius: 8px;
	border: 1px solid rgba(0, 0, 0, 0.8);
	padding: 10px 14px;
	background: #000;
	text-align: left;
	font-size: 12.5px;
	font-weight: 500;
	color: #fff;
	cursor: pointer;
	transition: background-color 0.15s;
}

.ship:hover {
	background: rgba(0, 0, 0, 0.85);
}

.ship:disabled {
	cursor: not-allowed;
	opacity: 0.4;
}

.ship--busy {
	background: rgba(0, 0, 0, 0.85);
}

.ship-hint {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10px;
	text-transform: uppercase;
	letter-spacing: 0.04em;
	color: rgba(255, 255, 255, 0.55);
}
</style>
