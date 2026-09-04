<script setup lang="ts">
/**
 * App root — mounts the 3D studio viewport with its DOM overlays.
 *
 * The WebGL scene (StudioScene) renders the device. The now-playing screen and
 * click-wheel are real DOM, layered on top in a viewport-filling absolute
 * container — each frame useDomOverlay warps them onto their 3D plane via a CSS
 * matrix3d homography (the manual replacement for drei's <Html transform>, which
 * TresJS does not ship). UI controls (view modes, colors, export) layer here in
 * later tasks.
 */
import StudioScene from '~/components/StudioScene.vue';
import IpodScreenOverlay from '~/components/IpodScreenOverlay.vue';
import IpodWheelOverlay from '~/components/IpodWheelOverlay.vue';
</script>

<template>
	<main class="studio">
		<StudioScene />
		<!-- DOM overlay layer: sits above the canvas, shares its viewport. -->
		<div class="overlay-layer">
			<IpodScreenOverlay />
			<IpodWheelOverlay />
		</div>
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
	/* Above the canvas; below any future control panels. */
	z-index: 10;
}
</style>
