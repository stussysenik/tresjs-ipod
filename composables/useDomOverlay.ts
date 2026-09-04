/**
 * useDomOverlay — drives a DOM portal so it drapes a 3D plane.
 *
 * TresJS ships no drei <Html> equivalent, so this is the manual replacement for its
 * perspective-correct quad warp: the in-canvas DomOverlayBridge projects the
 * plane's 4 world corners to screen pixels every frame and writes the resulting CSS
 * matrix3d homography + visibility into the shared domOverlays map. This composable
 * registers the plane, then returns reactive refs to that slot's transform/visible
 * for the overlay component to bind. The component lives in the normal DOM tree
 * (outside the canvas) and is positioned absolute at 0,0, so the warp maps it
 * straight onto the projected quad.
 *
 * All injection-dependent work stays inside the canvas bridge — overlays never
 * touch useTres()/useLoop() directly, so they work as DOM siblings of the canvas.
 *
 * The plane / pixel size are taken as reactive refs (e.g. computeds) so that when
 * the preset changes the geometry, the slot is re-registered with fresh values.
 */
import { computed, onUnmounted, watch, type ComputedRef, type Ref } from 'vue';
import type { OverlayPlane } from '~/lib/dom-overlay';
import { domOverlays, registerDomOverlay, unregisterDomOverlay } from '~/lib/dom-overlay-state';

export interface DomOverlayResult {
	/** CSS transform string (the matrix3d warp) — bind to the element's :style. */
	transform: ComputedRef<string>;
	/** Whether the plane currently faces the camera — bind to v-show. */
	visible: ComputedRef<boolean>;
}

export function useDomOverlay(
	id: string,
	plane: Ref<OverlayPlane>,
	pixelWidth: Ref<number>,
	pixelHeight: Ref<number>,
): DomOverlayResult {
	registerDomOverlay(id, plane.value, pixelWidth.value, pixelHeight.value);

	// Re-register whenever the plane or size changes (e.g. preset switch) so the
	// bridge always projects the current geometry.
	watch(
		() => [plane.value, pixelWidth.value, pixelHeight.value] as const,
		() => {
			registerDomOverlay(id, plane.value, pixelWidth.value, pixelHeight.value);
		},
	);

	const transform = computed(() => domOverlays.get(id)?.transform ?? 'none');
	const visible = computed(() => domOverlays.get(id)?.visible ?? false);

	onUnmounted(() => {
		unregisterDomOverlay(id);
	});

	return { transform, visible };
}
