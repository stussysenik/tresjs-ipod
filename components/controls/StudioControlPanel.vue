<script setup lang="ts">
/**
 * StudioControlPanel — the /3d control surface shell.
 *
 * One DOM tree, two layouts: a docked two-column rail on desktop (the original's
 * `lg:absolute` left/right columns), a bottom sheet on mobile that slides up from
 * the viewport edge. A single menu toggle at the top-right flips the mobile sheet.
 *
 * The eight cockpits are split into two groups that read as a "shoot pipeline":
 *   01–05 (left / first): Studio, Color, Now Playing, Battery, Camera
 *   06–08 (right / second): Lighting, Proof, Export
 * Re-ordering the pipeline is a one-file change — each cockpit owns only its job.
 *
 * Faithful to the original's monochrome hairline idiom. Reads/writes the Pinia
 * store directly (no dispatch props).
 */
import { ref } from 'vue';
import IpodStudioCockpit from './IpodStudioCockpit.vue';
import IpodColorCockpit from './IpodColorCockpit.vue';
import IpodNowPlayingCockpit from './IpodNowPlayingCockpit.vue';
import IpodBatteryCockpit from './IpodBatteryCockpit.vue';
import IpodCameraCockpit from './IpodCameraCockpit.vue';
import IpodLightingCockpit from './IpodLightingCockpit.vue';
import IpodExportProofPanel from './IpodExportProofPanel.vue';
import IpodExportDock from './IpodExportDock.vue';

const controlsOpen = ref(false);
</script>

<template>
	<!-- Menu toggle — top-right, flips the mobile sheet. -->
	<header class="panel-header">
		<button
			type="button"
			class="menu-btn"
			:class="{ 'menu-btn--open': controlsOpen }"
			:aria-expanded="controlsOpen"
			:aria-label="controlsOpen ? 'Close controls' : 'Open controls'"
			@click="controlsOpen = !controlsOpen"
		>
			<span class="menu-label">{{ controlsOpen ? 'Close' : 'Menu' }}</span>
			<span class="burger">
				<span class="burger-bar" :class="{ 'burger-bar--open': controlsOpen }" />
				<span class="burger-bar" :class="{ 'burger-bar--open': controlsOpen }" />
				<span class="burger-bar" :class="{ 'burger-bar--open': controlsOpen }" />
			</span>
		</button>
	</header>

	<!--
	  Control surface — bottom sheet on mobile, docked columns on desktop.
	  `controlsOpen` drives the mobile slide; desktop columns are always visible.
	-->
	<div
		class="surface"
		:class="{ 'surface--open': controlsOpen }"
	>
		<!-- Subject group (01–05) -->
		<div class="column">
			<IpodStudioCockpit :index="1" />
			<IpodColorCockpit :index="2" />
			<IpodNowPlayingCockpit :index="3" />
			<IpodBatteryCockpit :index="4" />
			<IpodCameraCockpit :index="5" />
		</div>

		<!-- Scene & capture group (06–08) -->
		<div class="column">
			<IpodLightingCockpit :index="6" />
			<IpodExportProofPanel :index="7" />
			<IpodExportDock :index="8" />
		</div>
	</div>
</template>

<style scoped>
/* ── Menu toggle ───────────────────────────────────────────────────────────── */
.panel-header {
	position: absolute;
	inset: 0 0 auto 0;
	z-index: 60;
	display: flex;
	height: 64px;
	align-items: center;
	justify-content: flex-end;
	padding: 0 24px;
	pointer-events: none;
}

.menu-btn {
	pointer-events: auto;
	display: flex;
	align-items: center;
	gap: 12px;
	border-radius: 9999px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	padding: 10px 16px;
	background: rgba(255, 255, 255, 0.7);
	backdrop-filter: blur(24px);
	color: rgba(0, 0, 0, 0.8);
	cursor: pointer;
	transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.menu-btn:hover {
	border-color: rgba(0, 0, 0, 0.3);
	background: rgba(255, 255, 255, 0.9);
}

.menu-btn:active {
	transform: scale(0.94);
}

.menu-btn--open {
	border-color: rgba(0, 0, 0, 0.2);
	background: #000;
	color: #fff;
}

.menu-label {
	font-size: 10px;
	font-weight: 900;
	text-transform: uppercase;
	letter-spacing: 0.2em;
}

.burger {
	position: relative;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	overflow: hidden;
	width: 16px;
	height: 12px;
}

.burger-bar {
	width: 100%;
	height: 1.5px;
	border-radius: 9999px;
	background: currentColor;
	transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
}

.burger-bar--open:nth-child(1) {
	transform: translateY(5.25px) rotate(45deg);
}

.burger-bar--open:nth-child(2) {
	transform: translateX(24px);
	opacity: 0;
}

.burger-bar--open:nth-child(3) {
	transform: translateY(-5.25px) rotate(-45deg);
}

/* ── Control surface ──────────────────────────────────────────────────────── */
.surface {
	position: fixed;
	inset-x: 0;
	bottom: 0;
	z-index: 30;
	display: flex;
	flex-direction: column;
	gap: 16px;
	overflow-y: auto;
	overscroll-behavior: contain;
	max-height: 75dvh;
	width: 100%;
	max-width: 448px;
	margin: 0 auto;
	padding: 20px 20px 48px;
	border-top: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 32px 32px 0 0;
	background: rgba(255, 255, 255, 0.9);
	backdrop-filter: blur(40px);
	transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1);
	will-change: transform;
	transform: translateY(100%);
}

.surface--open {
	transform: translateY(0);
	box-shadow: 0 -20px 80px -10px rgba(0, 0, 0, 0.15);
}

.column {
	display: flex;
	flex-direction: column;
	gap: 16px;
}

/* ── Desktop: docked two-column rail ─────────────────────────────────────── */
@media (min-width: 1024px) {
	.surface {
		/* Positioning context for the two absolutely-positioned columns; out of flow. */
		position: absolute;
		inset: 96px 24px auto auto;
		z-index: 10;
		display: block;
		width: auto;
		max-width: none;
		margin: 0;
		padding: 0;
		border: none;
		border-radius: 0;
		background: transparent;
		backdrop-filter: none;
		transform: none;
		overflow: visible;
		max-height: none;
		pointer-events: none;
	}

	.column {
		position: absolute;
		top: 0;
		pointer-events: auto;
		width: 280px;
		max-height: calc(100dvh - 128px);
		overflow-y: auto;
		gap: 16px;
		padding-bottom: 32px;
	}

	/* 01–05 on the left, 06–08 on the right. */
	.column:first-child {
		left: 0;
	}

	.column:last-child {
		right: 0;
	}
}
</style>
