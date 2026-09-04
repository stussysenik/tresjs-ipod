<script setup lang="ts">
/**
 * IpodScreenOverlay — the now-playing screen as a DOM portal draped over the 3D
 * screen plane.
 *
 * Lives in the normal DOM tree (outside the canvas). useDomOverlay projects the
 * screen plane's 4 world corners to screen pixels every frame and writes a CSS
 * matrix3d warp + visibility here; we bind those to the root element. The inner
 * content is laid out from derived screen tokens so it matches the original's
 * hand-tuned now-playing scene at any preset scale.
 */
import { computed } from 'vue';
import * as THREE from 'three';
import { useIpodStore } from '~/stores/ipod';
import { deriveIpod3DDimensions } from '~/lib/dimensions';
import { zLayers } from '~/lib/geometry';
import { deriveScreenLayout } from '~/lib/screen-layout';
import { useDomOverlay } from '~/composables/useDomOverlay';

const store = useIpodStore();

const dims = computed(() => deriveIpod3DDimensions(store.preset));
const z = computed(() => zLayers(dims.value.depth));
const layout = computed(() => deriveScreenLayout(dims.value.screenHtmlPx));

// The screen plane in world space: centred on the screen axis, at the screen's
// HTML z-layer, with the body's local +x/+y as the in-plane axes.
const plane = computed(() => ({
	center: new THREE.Vector3(0, dims.value.screenCenterY, z.value.screenHtml),
	right: new THREE.Vector3(1, 0, 0),
	up: new THREE.Vector3(0, 1, 0),
	halfWidth: dims.value.screenW / 2,
	halfHeight: dims.value.screenH / 2,
}));

const pixelSize = computed(() => ({
	w: dims.value.screenHtmlPx.width,
	h: dims.value.screenHtmlPx.height,
}));

const pixelW = computed(() => pixelSize.value.w);
const pixelH = computed(() => pixelSize.value.h);

const { transform, visible } = useDomOverlay(
	'ipod-screen',
	plane,
	pixelW,
	pixelH,
);

// Elapsed / remaining mm:ss for the footer.
function fmt(sec: number): string {
	const s = Math.max(0, Math.floor(sec));
	const m = Math.floor(s / 60);
	const r = s % 60;
	return `${m}:${r.toString().padStart(2, '0')}`;
}
</script>

<template>
	<div
		v-show="visible"
		class="screen-overlay"
		:style="{
			width: pixelSize.w + 'px',
			height: pixelSize.h + 'px',
			transform,
		}"
		data-testid="ipod-screen-overlay"
	>
		<!-- content frame: recessed-under-glass, white LCD -->
		<div class="screen-frame">
			<!-- status bar -->
			<div class="status-bar">
				<span class="status-label">Now Playing</span>
				<div class="status-right">
					<svg class="play-indicator" viewBox="0 0 8 7" aria-hidden="true">
						<path
							d="M1.5 0.5L6.5 3.5L1.5 6.5V0.5Z"
							fill="currentColor"
							stroke="rgba(255,255,255,0.75)"
							stroke-width="0.75"
							stroke-linejoin="round"
						/>
					</svg>
					<span class="battery">▮▮▮▯</span>
				</div>
			</div>

			<!-- content grid: artwork | track meta -->
			<div class="content-grid">
				<div class="artwork-wrap">
					<div class="artwork" :style="{ backgroundImage: `url(${store.metadata.artwork})` }" />
				</div>
				<div class="track-meta">
					<div class="title">{{ store.metadata.title }}</div>
					<div class="artist">{{ store.metadata.artist }}</div>
					<div class="album">{{ store.metadata.album }}</div>
					<div class="track-info">
						{{ store.metadata.trackNumber }} of {{ store.metadata.totalTracks }}
					</div>
				</div>
			</div>

			<!-- progress footer -->
			<div class="progress-footer">
				<span class="time elapsed">{{ fmt(store.playback.currentTime) }}</span>
				<div class="progress-track">
					<div
						class="progress-fill"
						:style="{ width: (store.playback.currentTime / store.playback.duration) * 100 + '%' }"
					/>
				</div>
				<span class="time remaining">{{ fmt(store.playback.duration - store.playback.currentTime) }}</span>
			</div>
		</div>
	</div>
</template>

<style scoped>
.screen-overlay {
	position: absolute;
	top: 0;
	left: 0;
	/* The matrix3d warp is perspective-correct but the element itself must not
	   introduce its own transform-origin surprises. */
	transform-origin: 0 0;
	pointer-events: none;
	/* Promote to its own layer so the per-frame transform composite is cheap. */
	will-change: transform;
}

.screen-frame {
	position: relative;
	width: 100%;
	height: 100%;
	overflow: hidden;
	border-radius: inherit;
	background: #f5f5f3;
	font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
	box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.22);
	display: flex;
	flex-direction: column;
}

.status-bar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-shrink: 0;
	padding: 0 v-bind('layout.statusBarPaddingX + "px"');
	height: v-bind('layout.statusBarHeight + "px"');
	background: #f9fafb;
	border-bottom: 1px solid #e5e7eb;
}

.status-label {
	font-weight: 700;
	font-size: v-bind('Math.max(9, layout.statusBarHeight - 7) + "px"');
	letter-spacing: -0.03em;
	color: #1a1a1a;
	padding-left: 2px;
}

.status-right {
	display: flex;
	align-items: center;
	gap: 5px;
	color: #1a1a1a;
}

.play-indicator {
	width: 14px;
	height: 12px;
}

.battery {
	font-size: 10px;
	letter-spacing: -1px;
}

.content-grid {
	flex: 1;
	display: grid;
	grid-template-columns: v-bind('layout.artworkColumnWidth + "px"') minmax(0, 1fr);
	column-gap: v-bind('layout.contentGapX + "px"');
	padding: v-bind('layout.contentPaddingTop + "px"') v-bind('layout.contentPaddingX + "px"') 0;
	min-height: 0;
}

.artwork-wrap {
	display: flex;
	align-items: center;
	justify-content: flex-start;
}

.artwork {
	width: v-bind('layout.artworkSize + "px"');
	height: v-bind('layout.artworkSize + "px"');
	background-size: cover;
	background-position: center;
	background-color: #f0f0ee;
	box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.12);
	filter: saturate(1.06) contrast(1.03);
	transform: translateZ(0);
}

.track-meta {
	display: flex;
	flex-direction: column;
	justify-content: flex-start;
	min-width: 0;
	padding-top: 44px;
	text-align: left;
}

.title {
	font-weight: 700;
	font-size: v-bind('layout.titleFontSize + "px"');
	line-height: 1.05;
	letter-spacing: -0.03em;
	color: #1a1a1a;
	margin-bottom: v-bind('layout.titleMarginBottom + "px"');
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.artist {
	font-size: v-bind('layout.artistFontSize + "px"');
	line-height: 1.25;
	letter-spacing: -0.01em;
	color: #555;
	margin-bottom: v-bind('layout.artistMarginBottom + "px"');
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.album {
	font-size: v-bind('layout.albumFontSize + "px"');
	line-height: 1.25;
	letter-spacing: -0.01em;
	color: #555;
	margin-bottom: v-bind('layout.albumMarginBottom + "px"');
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}

.track-info {
	font-size: v-bind('layout.metaFontSize + "px"');
	line-height: 1.4;
	letter-spacing: 0.01em;
	color: #777;
}

.progress-footer {
	position: absolute;
	left: 0;
	right: 0;
	bottom: v-bind('layout.progressBottom + "px"');
	height: v-bind('layout.progressHeight + "px"');
	padding: v-bind('layout.progressPaddingTop + "px"') v-bind('layout.statusBarPaddingX + "px"') 0;
	display: flex;
	align-items: center;
	justify-content: space-between;
	font-weight: 700;
	font-variant-numeric: tabular-nums;
	font-size: v-bind('Math.max(9, layout.metaFontSize + 1) + "px"');
	letter-spacing: -0.01em;
	color: #1a1a1a;
}

.time {
	flex-shrink: 0;
	width: v-bind('Math.max(28, Math.round((Math.max(9, layout.metaFontSize + 1)) * 1.8)) + "px"');
}

.time.elapsed {
	text-align: left;
}

.time.remaining {
	text-align: right;
}

.progress-track {
	flex: 1;
	min-width: 0;
	margin: 0 7px;
	height: 8px;
	border-radius: 4px;
	background: #e2e4e6;
	overflow: hidden;
}

.progress-fill {
	height: 100%;
	background: #6b6b6b;
	border-radius: 4px;
}
</style>
