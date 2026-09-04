<script setup lang="ts">
/**
 * App root — mounts the 3D studio viewport with its DOM overlays and control surface.
 *
 * The WebGL scene (StudioScene) renders the device. The now-playing screen and
 * click-wheel are real DOM, layered on top in a viewport-filling absolute
 * container — each frame useDomOverlay warps them onto their 3D plane via a CSS
 * matrix3d homography (the manual replacement for drei's <Html transform>, which
 * TresJS does not ship). The control panel (two-column rail on desktop, bottom
 * sheet on mobile) and the export veil + notice toast layer on top of everything.
 */
import { computed } from 'vue';
import StudioScene from '~/components/StudioScene.vue';
import IpodScreenOverlay from '~/components/IpodScreenOverlay.vue';
import IpodWheelOverlay from '~/components/IpodWheelOverlay.vue';
import StudioControlPanel from '~/components/controls/StudioControlPanel.vue';
import { useIpodStore } from '~/stores/ipod';

const store = useIpodStore();

const exporting = computed(() => store.exportRuntime.state !== 'idle');
const bg = computed(() => store.presentation.bgColor);
</script>

<template>
	<main class="studio">
		<StudioScene />
		<!-- DOM overlay layer: sits above the canvas, shares its viewport. -->
		<div class="overlay-layer">
			<IpodScreenOverlay />
			<IpodWheelOverlay />
		</div>
		<!-- Control surface — two-column rail (desktop) / bottom sheet (mobile). -->
		<StudioControlPanel />
		<!-- Export veil — shutter snap + flash, then encoding state. -->
		<Transition name="veil">
			<div
				v-if="exporting"
				class="veil"
				:style="`--veil-bg:${bg}F8`"
			>
				<div class="veil-flash" />
				<div class="veil-blades">
					<div class="veil-blade veil-blade--top" />
					<div class="veil-blade veil-blade--bottom" />
				</div>
				<div class="veil-center">
					<div class="veil-title">
						<span>{{
							store.exportRuntime.state === 'clip' ? 'Cinematic Render' : store.exportRuntime.state === 'glb' ? 'Model Export' : 'Optic Capture'
						}}</span>
						<span class="veil-rule" />
					</div>
					<div class="veil-progress">
						<div class="veil-track">
							<div class="veil-scan" />
						</div>
						<div class="veil-progress-labels">
							<span class="veil-pulse">CALIBRATING</span>
							<span>READY</span>
						</div>
					</div>
				</div>
			</div>
		</Transition>
		<!-- Transient notice toast -->
		<Transition name="notice">
			<div v-if="store.exportRuntime.notice" class="notice">
				{{ store.exportRuntime.notice }}
			</div>
		</Transition>
	</main>
</template>

<style scoped>
.studio {
	position: fixed;
	inset: 0;
	width: 100%;
	height: 100%;
}

.overlay-layer {
	position: absolute;
	inset: 0;
	pointer-events: none;
	/* Above the canvas; below the control panels + veil. */
	z-index: 10;
}

/* ── Export veil ──────────────────────────────────────────────────────────── */
.veil {
	position: absolute;
	inset: 0;
	z-index: 100;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 32px;
	backdrop-filter: blur(48px);
	background: var(--veil-bg);
}

.veil-flash {
	position: absolute;
	inset: 0;
	z-index: 110;
	background: #fff;
	animation: shutterFlash 0.6s ease-out forwards;
	pointer-events: none;
	will-change: opacity;
}

.veil-blades {
	position: absolute;
	inset: 0;
	z-index: 105;
	overflow: hidden;
	pointer-events: none;
}

.veil-blade {
	position: absolute;
	left: 0;
	width: 100%;
	height: 50%;
	background: #000;
	will-change: transform;
}

.veil-blade--top {
	top: 0;
	animation: shutterBladeDown 0.6s cubic-bezier(0.19, 1, 0.22, 1) forwards;
}

.veil-blade--bottom {
	bottom: 0;
	animation: shutterBladeUp 0.6s cubic-bezier(0.19, 1, 0.22, 1) forwards;
}

.veil-center {
	position: relative;
	z-index: 120;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 32px;
}

.veil-title {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	font-size: 10px;
	font-weight: 900;
	text-transform: uppercase;
	letter-spacing: 0.45em;
	color: rgba(0, 0, 0, 0.8);
}

.veil-rule {
	width: 48px;
	height: 2px;
	background: rgba(0, 0, 0, 0.3);
}

.veil-progress {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 16px;
}

.veil-track {
	position: relative;
	width: 320px;
	height: 2px;
	overflow: hidden;
	border-radius: 9999px;
	background: rgba(0, 0, 0, 0.05);
}

.veil-scan {
	position: absolute;
	height: 100%;
	width: 33%;
	border-radius: 9999px;
	background: rgba(0, 0, 0, 0.6);
	animation: shutterScan 0.5s infinite linear;
}

.veil-progress-labels {
	display: flex;
	width: 100%;
	align-items: center;
	justify-content: space-between;
	padding: 0 4px;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10px;
	font-weight: 900;
	font-variant-numeric: tabular-nums;
	letter-spacing: -0.02em;
	color: rgba(0, 0, 0, 0.5);
}

.veil-pulse {
	animation: pulse 1s infinite;
}

@keyframes shutterFlash {
	0% { opacity: 0; }
	2% { opacity: 1; }
	100% { opacity: 0; }
}

@keyframes shutterBladeDown {
	0% { transform: translateY(-100%); }
	15% { transform: translateY(0); }
	85% { transform: translateY(0); }
	100% { transform: translateY(-82%); }
}

@keyframes shutterBladeUp {
	0% { transform: translateY(100%); }
	15% { transform: translateY(0); }
	85% { transform: translateY(0); }
	100% { transform: translateY(82%); }
}

@keyframes shutterScan {
	0% { transform: translateX(-100%); }
	100% { transform: translateX(300%); }
}

@keyframes pulse {
	0%, 100% { opacity: 1; }
	50% { opacity: 0.4; }
}

/* Veil enter/leave transition */
.veil-enter-active,
.veil-leave-active {
	transition: opacity 0.3s;
}

.veil-enter-from,
.veil-leave-to {
	opacity: 0;
}

/* ── Notice toast ─────────────────────────────────────────────────────────── */
.notice {
	position: absolute;
	bottom: 80px;
	left: 50%;
	z-index: 110;
	transform: translateX(-50%);
	border-radius: 9999px;
	border: 1px solid rgba(255, 255, 255, 0.15);
	padding: 6px 16px;
	background: rgba(0, 0, 0, 0.55);
	backdrop-filter: blur(12px);
	font-size: 12px;
	font-weight: 500;
	color: rgba(255, 255, 255, 0.8);
	pointer-events: none;
}

.notice-enter-active,
.notice-leave-active {
	transition: opacity 0.3s, transform 0.3s;
}

.notice-enter-from,
.notice-leave-to {
	opacity: 0;
	transform: translateX(-50%) translateY(8px);
}
</style>
