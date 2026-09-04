<script setup lang="ts">
/**
 * IpodStudioCockpit — interaction mode + the presentation toggles (lock editing,
 * marquee, edge ports, touch controls).
 *
 * Faithful to the original's studio cockpit. Interaction mode drives the on-device
 * OS screen behaviour — that subsystem lands in a later task, so the segmented
 * control is wired to the store but surfaces a "coming online" notice until then.
 * The toggles (marquee, ports) wire straight to existing store actions.
 */
import { computed } from 'vue';
import { useIpodStore } from '~/stores/ipod';
import CockpitHeader from './CockpitHeader.vue';
import SegmentedButton from './SegmentedButton.vue';
import ToggleRow from './ToggleRow.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

const MODES = [
	{ id: 'direct', label: 'Direct' },
	{ id: 'ipod-os', label: 'iPod OS' },
	{ id: 'ipod-os-original', label: 'Original' },
] as const;

const model = computed({
	get: () => store.interaction.model,
	set: (v: string) => store.setInteractionModel(v as typeof store.interaction.model),
});

// Marquee + ports wire to existing store actions.
const marquee = computed({
	get: () => store.studio.marquee,
	set: () => store.toggleMarquee(),
});
const showPorts = computed({
	get: () => store.studio.showPorts,
	set: () => store.togglePorts(),
});

// Touch controls + lock editing are stage-local UI state for now (the on-device
// OS screen they affect lands later). Kept as refs so the toggles are live.
const touchControls = ref(false);
const interactionLocked = ref(false);

import { ref } from 'vue';
</script>

<template>
	<div class="cockpit">
		<CockpitHeader :index="props.index" title="Studio" />

		{/* Interaction mode — segmented, mirrors the 2D workbench */}
		<div class="body-section">
			<span class="mini-label">Interaction</span>
			<div class="gap" />
			<SegmentedButton v-model="model" :options="MODES" />
		</div>

		<ToggleRow v-model="interactionLocked" label="Lock editing" hint="Clean state for screenshots & export" />
		<ToggleRow v-model="marquee" label="Marquee" hint="Scroll overflowing track titles" />
		<ToggleRow v-model="showPorts" label="Edge ports" hint="Jack, hold switch & 30-pin dock" />
		<ToggleRow v-model="touchControls" label="Touch controls" hint="On-screen orbit, snap & pinch (mobile)" />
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

.body-section {
	display: flex;
	flex-direction: column;
	gap: 8px;
	border-bottom: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.75rem 0.875rem 0.625rem;
}

.gap {
	height: 0;
}

.mini-label {
	font-size: 9px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.18em;
	color: rgba(0, 0, 0, 0.35);
}
</style>
