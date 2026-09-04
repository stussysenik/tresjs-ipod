/**
 * Shared bridge that carries the TresJS render context out to the DOM overlays.
 *
 * useTres() / useLoop() rely on Vue's inject(), which only resolves inside the
 * TresCanvas subtree — but the screen/wheel overlays are real DOM layered *beside*
 * the canvas, so they can't inject. The fix: ALL context-dependent work (the
 * per-frame render loop) runs inside the in-canvas DomOverlayBridge, which writes
 * computed {transform, visible} per overlay id into this shared reactive map. The
 * overlay components are pure DOM consumers — they register their plane, read their
 * slot, and bind it. No injection, no prop drilling.
 */
import { reactive } from 'vue';
import type { OverlayPlane } from './dom-overlay';

export interface OverlaySlot {
	plane: OverlayPlane;
	pixelWidth: number;
	pixelHeight: number;
	/** Written each frame by the bridge; bound by the overlay component. */
	transform: string;
	visible: boolean;
}

/** Keyed by registration id. */
export const domOverlays = reactive(new Map<string, OverlaySlot>());

export function registerDomOverlay(id: string, plane: OverlayPlane, pixelWidth: number, pixelHeight: number) {
	domOverlays.set(id, { plane, pixelWidth, pixelHeight, transform: 'none', visible: false });
}

export function unregisterDomOverlay(id: string) {
	domOverlays.delete(id);
}
