<script setup lang="ts">
/**
 * StudioCaptureBridge — registers the live three.js objects into the capture bus.
 *
 * Must live INSIDE <TresCanvas/> (it uses useTres). On mount it reads gl/scene/
 * camera and hands them to the capture bus singleton; the export dock reads them
 * back from outside the canvas. Same bridge pattern as the camera + DOM overlays.
 */
import { onMounted } from 'vue';
import { useTres } from '@tresjs/core';
import { registerCaptureTargets } from '~/lib/capture-bus';

const { renderer, scene, camera } = useTres();

onMounted(() => {
	const gl = renderer.value;
	const sc = scene.value as unknown as import('three').Scene;
	const cam = camera.value;
	if (gl && sc && cam) {
		registerCaptureTargets({ gl, scene: sc, camera: cam });
	}
});
</script>

<template>
	<!-- Renders nothing — purely a registration side-effect. -->
</template>
