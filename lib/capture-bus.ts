/**
 * Capture bus — the bridge that carries the live three.js objects across the
 * TresCanvas boundary.
 *
 * The WebGL renderer, scene, and camera are born INSIDE <TresCanvas> (they only
 * exist while the canvas context is mounted). The export dock — the thing that
 * triggers a capture — lives OUTSIDE the canvas in the normal DOM tree. There is
 * no prop-drilling path between them, exactly the same gap the camera rig and the
 * DOM overlays face.
 *
 * So a tiny <StudioCaptureBridge/> component mounted inside the canvas registers
 * the live gl/scene/camera into this singleton on mount; the dock reads them back
 * through `useStudioCapture()`. Same bridge pattern as the camera + overlays — no
 * new idea, just the one the codebase already uses. Framework-free at this layer:
 * just a mutable holder of three refs.
 */
import * as THREE from 'three';

export interface CaptureTargets {
	gl: THREE.WebGLRenderer;
	scene: THREE.Scene;
	camera: THREE.Camera;
}

let targets: CaptureTargets | null = null;

/** Called once by the bridge inside TresCanvas. Idempotent. */
export function registerCaptureTargets(t: CaptureTargets) {
	targets = t;
}

/** True once the canvas has mounted and capture is possible. */
export function isCaptureReady(): boolean {
	return targets !== null;
}

/**
 * Read the live targets. Returns null until the bridge has registered them, or if
 * the canvas has unmounted. Callers gate on this rather than throwing.
 */
export function getCaptureTargets(): CaptureTargets | null {
	return targets;
}
