<script setup lang="ts">
/**
 * IpodWheelOverlay — the click-wheel glyphs + hit areas as a DOM portal draped
 * over the 3D wheel plane.
 *
 * CHROMELESS: the 3D geometry already paints the wheel ring, select button, and
 * material. This overlay contributes only the screen-printed labels (MENU, the
 * transport icons) and their touch targets, so the flat 2D chrome never fights
 * the rendered metal. useDomOverlay warps the square DOM plane onto the wheel's
 * projected quad; the circular clip (border-radius: 50%) masks it to the disc.
 */
import { computed } from 'vue';
import * as THREE from 'three';
import { useIpodStore } from '~/stores/ipod';
import { deriveIpod3DDimensions } from '~/lib/dimensions';
import { zLayers } from '~/lib/geometry';
import { deriveWheelLayout } from '~/lib/screen-layout';
import { useDomOverlay } from '~/composables/useDomOverlay';

const store = useIpodStore();

const dims = computed(() => deriveIpod3DDimensions(store.preset));
const z = computed(() => zLayers(dims.value.depth));
const layout = computed(() => deriveWheelLayout(dims.value.wheelHtmlPx));

// Wheel plane: centred on the wheel axis, at the wheel HTML z-layer. The DOM
// plane is the full wheel disc; border-radius clips it to a circle.
const plane = computed(() => ({
	center: new THREE.Vector3(0, dims.value.wheelCenterY, z.value.wheelHtml),
	right: new THREE.Vector3(1, 0, 0),
	up: new THREE.Vector3(0, 1, 0),
	halfWidth: dims.value.wheelOuterR,
	halfHeight: dims.value.wheelOuterR,
}));

const pixelSize = computed(() => ({
	w: dims.value.wheelHtmlPx.width,
	h: dims.value.wheelHtmlPx.height,
}));

const pixelW = computed(() => pixelSize.value.w);
const pixelH = computed(() => pixelSize.value.h);

const { transform, visible } = useDomOverlay(
	'ipod-wheel',
	plane,
	pixelW,
	pixelH,
);

// Label colour follows the derived wheel colorway (light on dark, dark on light).
const labelColor = computed(() => store.wheelColors.label);

const onMenu = () => {};
const onPrev = () => {};
const onNext = () => {};
const onPlayPause = () => {};
const onCenter = () => {};
</script>

<template>
	<div
		v-show="visible"
		class="wheel-overlay"
		:style="{
			width: pixelSize.w + 'px',
			height: pixelSize.h + 'px',
			transform,
		}"
		data-testid="ipod-wheel-overlay"
	>
		<div class="wheel-disc">
			<!-- MENU — top -->
			<button
				type="button"
				class="label menu"
				data-testid="click-wheel-menu-button"
				@click.stop="onMenu"
				@pointerdown.stop
			>
				Menu
			</button>

			<!-- play/pause — bottom -->
			<button
				type="button"
				class="label playpause"
				data-testid="click-wheel-playpause-button"
				@click.stop="onPlayPause"
				@pointerdown.stop
			>
				<svg viewBox="0 0 24 16" fill="currentColor" aria-hidden="true">
					<polygon points="1,1 10,8 1,15" />
					<rect x="13" y="1" width="3.5" height="14" rx="0.5" />
					<rect x="19" y="1" width="3.5" height="14" rx="0.5" />
				</svg>
			</button>

			<!-- prev — left -->
			<button
				type="button"
				class="label prev"
				data-testid="click-wheel-prev-button"
				@click.stop="onPrev"
				@pointerdown.stop
			>
				<svg viewBox="0 0 24 16" fill="currentColor" aria-hidden="true">
					<rect x="1" y="1" width="2.5" height="14" rx="0.5" />
					<polygon points="14,1 5,8 14,15" />
					<polygon points="23,1 14,8 23,15" />
				</svg>
			</button>

			<!-- next — right -->
			<button
				type="button"
				class="label next"
				data-testid="click-wheel-next-button"
				@click.stop="onNext"
				@pointerdown.stop
			>
				<svg viewBox="0 0 24 16" fill="currentColor" aria-hidden="true">
					<polygon points="1,1 10,8 1,15" />
					<polygon points="10,1 19,8 10,15" />
					<rect x="20.5" y="1" width="2.5" height="14" rx="0.5" />
				</svg>
			</button>

			<!-- center button hit area (3D paints the chrome) -->
			<button
				type="button"
				class="center-btn"
				data-testid="click-wheel-center"
				@click.stop="onCenter"
				@pointerdown.stop
			/>
		</div>
	</div>
</template>

<style scoped>
.wheel-overlay {
	position: absolute;
	top: 0;
	left: 0;
	transform-origin: 0 0;
	pointer-events: none;
	will-change: transform;
}

.wheel-disc {
	position: relative;
	width: 100%;
	height: 100%;
	border-radius: 50%;
	/* The DOM plane is square; clip to the disc so the corners never show past the
	   wheel bore. */
	overflow: hidden;
}

.label {
	position: absolute;
	left: 50%;
	background: transparent;
	border: none;
	padding: 0.65rem 1rem;
	color: v-bind('labelColor');
	font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
	filter: drop-shadow(0 1px 1px rgba(255, 255, 255, 0.35))
		drop-shadow(0 -0.5px 1px rgba(0, 0, 0, 0.3));
	pointer-events: auto;
	cursor: pointer;
}

.menu {
	top: v-bind('layout.labelSeat + "px"');
	transform: translate(-50%, -50%);
	font-size: v-bind('layout.labelFontSize + "px"');
	font-weight: 700;
	letter-spacing: v-bind('layout.labelTracking');
	text-transform: uppercase;
}

.playpause {
	bottom: v-bind('layout.labelSeat + "px"');
	transform: translate(-50%, 50%);
	display: flex;
	align-items: center;
}

.playpause svg {
	width: v-bind('layout.playPauseIconSize * 1.5 + "px"');
	height: v-bind('layout.playPauseIconSize + "px"');
}

.prev {
	top: 50%;
	left: v-bind('layout.labelSeat + "px"');
	transform: translate(-50%, -50%);
}

.prev svg {
	width: v-bind('layout.sideIconSize * 1.4 + "px"');
	height: v-bind('layout.sideIconSize + "px"');
}

.next {
	top: 50%;
	right: v-bind('layout.labelSeat + "px"');
	transform: translate(50%, -50%);
}

.next svg {
	width: v-bind('layout.sideIconSize * 1.4 + "px"');
	height: v-bind('layout.sideIconSize + "px"');
}

.center-btn {
	position: absolute;
	top: 50%;
	left: 50%;
	width: v-bind('(dims.wheelHtmlPx.width * (76.2 / 212.9)) + "px"');
	height: v-bind('(dims.wheelHtmlPx.width * (76.2 / 212.9)) + "px"');
	transform: translate(-50%, -50%);
	border-radius: 50%;
	border: none;
	outline: none;
	background: transparent;
	pointer-events: auto;
	cursor: pointer;
}
</style>
