<script setup lang="ts">
/**
 * CockpitHeader — the numbered header every /3d cockpit wears.
 *
 * One shared header turns a pile of panels into a single ordered sequence the eye
 * can follow top-to-bottom (a "shoot pipeline" cadence): a zero-padded number chip
 * plus a one-word title. The position lives in the parent (the one place that owns
 * card order), so re-ordering the pipeline is a one-file change.
 *
 * Preserves the hairline idiom: a tracked-uppercase label on the left and an
 * optional affordance on the right (lock, switch, readout), separated from the
 * body by a single hairline rule.
 */
defineProps<{
	/** 1-based position in the control surface; rendered as a zero-padded chip (e.g. "04"). */
	index: number;
	/** The card's single-job title (e.g. "Camera"). */
	title: string;
}>();
</script>

<template>
	<header class="cockpit-header">
		<span class="cockpit-title">
			<span class="cockpit-index">{{ String(index).padStart(2, '0') }}</span>
			<span class="cockpit-label">{{ title }}</span>
		</span>
		<span class="cockpit-right">
			<slot />
		</span>
	</header>
</template>

<style scoped>
.cockpit-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	border-bottom: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.75rem 0.875rem 0.625rem;
}

.cockpit-title {
	display: flex;
	align-items: baseline;
	gap: 0.375rem;
}

.cockpit-index {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 9px;
	font-weight: 600;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.25);
}

.cockpit-label {
	font-size: 9px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.18em;
	color: rgba(0, 0, 0, 0.4);
}

.cockpit-right {
	display: flex;
	align-items: center;
}
</style>
