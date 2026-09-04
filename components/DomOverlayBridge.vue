<script setup lang="ts">
/**
 * DomOverlayBridge — the conduit that carries the TresJS context out to the DOM
 * overlays.
 *
 * It lives INSIDE the TresCanvas (so useTres()/useLoop()'s injection resolves) and
 * runs one onBeforeRender pass over every registered overlay, projecting its plane
 * to screen and writing the resulting CSS matrix3d warp + visibility into the
 * shared domOverlays map. The screen/wheel overlays — real DOM layered beside the
 * canvas — read their own slot from that map and bind it. Renders nothing; pure
 * plumbing that keeps all injection-dependent work inside the canvas.
 */
import { onUnmounted } from 'vue';
import { useTres, useLoop } from '@tresjs/core';
import { domOverlays } from '~/lib/dom-overlay-state';
import { computeOverlay } from '~/lib/dom-overlay';

const { camera, sizes } = useTres();

const { onBeforeRender } = useLoop();
onBeforeRender(() => {
	const cam = camera.value as Parameters<typeof computeOverlay>[1] | undefined;
	if (!cam) return;
	const cssW = sizes.width.value;
	const cssH = sizes.height.value;
	for (const slot of domOverlays.values()) {
		const result = computeOverlay(slot.plane, cam, cssW, cssH, slot.pixelWidth, slot.pixelHeight);
		slot.transform = result.transform;
		slot.visible = result.visible;
	}
});

onUnmounted(() => {
	// no-op: bridge lives for the canvas lifetime
});
</script>

<template>
	<!-- plumbing only -->
</template>
