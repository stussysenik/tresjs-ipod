/**
 * useStudioCamera — custom spherical orbit/dolly rig.
 *
 * Ported faithfully from the original's OrbitRig. The original deliberately does
 * NOT use OrbitControls — it programs the camera in studio coordinates (azimuth,
 * elevation, reach) with focus presets, responsive fit, and critically damped
 * easing toward a goal. This composable replicates that core behavior for TresJS:
 *
 *   • spherical goal (az/pol/rad) eased toward each frame
 *   • pointer drag → azimuth/polar, wheel → dolly (reach)
 *   • focus presets (product/front/back) with azimuth unwrapping
 *   • responsive fit floor so the device never crops on narrow viewports
 *
 * Call this from inside a TresCanvas child (it uses useTres + useLoop). The
 * playhead/preview (clip flying) is owned by the export path — this is the
 * free-compose rig. Returns imperative handles for the UI to drive.
 */
import { ref, reactive, onUnmounted, watch } from 'vue';
import * as THREE from 'three';
import { useTres, useLoop } from '@tresjs/core';

export type CameraFocus = 'product' | 'front' | 'back';

interface Spherical {
	az: number; // radians, plan view
	pol: number; // radians, polar from +Y
	rad: number; // reach / dolly distance
}

const TWO_PI = Math.PI * 2;

/** Default framing per focus. */
const FOCUS_PRESETS: Record<CameraFocus, Spherical> = {
	product: { az: 0.42, pol: 1.18, rad: 14 }, // gentle 3/4
	front: { az: 0, pol: Math.PI / 2, rad: 13 }, // dead-on
	back: { az: Math.PI, pol: Math.PI / 2, rad: 13 }, // behind
};

export function useStudioCamera(focus: CameraFocus = 'product', locked = false) {
	const { camera, renderer, sizes } = useTres();

	const focusRef = ref(focus);
	const lockedRef = ref(locked);

	const initial = FOCUS_PRESETS[focus];
	const cur: Spherical = { az: initial.az, pol: initial.pol, rad: initial.rad + 5 };
	const goal: Spherical = { az: initial.az, pol: initial.pol, rad: initial.rad };
	const target = new THREE.Vector3(0, 0, 0);

	// Responsive fit floor — recomputed on resize.
	const fitReach = ref(initial.rad);
	function recomputeFit() {
		const cam = camera.value as THREE.PerspectiveCamera | undefined;
		if (!cam) return;
		const tanHalf = Math.tan((cam.fov * Math.PI) / 360);
		const aspect = sizes.width.value / Math.max(1, sizes.height.value);
		const HALF_H = 3.6;
		const HALF_W = 2.55;
		const fit = Math.max(HALF_H / tanHalf, HALF_W / (tanHalf * aspect));
		fitReach.value = THREE.MathUtils.clamp(fit, 5.5, 22);
		if (goal.rad < fitReach.value) goal.rad = fitReach.value;
	}
	recomputeFit();

	// ── Pointer / wheel input ──────────────────────────────────────────────────────────
	const dragging = ref(false);
	const last = { x: 0, y: 0 };

	function onPointerDown(e: PointerEvent) {
		if (lockedRef.value) return;
		dragging.value = true;
		last.x = e.clientX;
		last.y = e.clientY;
	}
	function onPointerMove(e: PointerEvent) {
		if (!dragging.value) return;
		const dx = e.clientX - last.x;
		const dy = e.clientY - last.y;
		last.x = e.clientX;
		last.y = e.clientY;
		goal.az -= dx * 0.006;
		goal.pol = THREE.MathUtils.clamp(goal.pol - dy * 0.006, 0.18, Math.PI - 0.18);
	}
	function onPointerUp() {
		dragging.value = false;
	}
	function onWheel(e: WheelEvent) {
		if (lockedRef.value) return;
		e.preventDefault();
		goal.rad = THREE.MathUtils.clamp(goal.rad + e.deltaY * 0.012, 5.5, 22);
	}

	const el = renderer.value.domElement;
	el.addEventListener('pointerdown', onPointerDown);
	window.addEventListener('pointermove', onPointerMove);
	window.addEventListener('pointerup', onPointerUp);
	el.addEventListener('wheel', onWheel, { passive: false });
	watch(sizes.width, recomputeFit);

	onUnmounted(() => {
		el.removeEventListener('pointerdown', onPointerDown);
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerup', onPointerUp);
		el.removeEventListener('wheel', onWheel);
	});

	// ── Focus changes ──────────────────────────────────────────────────────────────────
	function applyFocus(next: CameraFocus) {
		const preset = FOCUS_PRESETS[next];
		let az = preset.az;
		// Unwrap azimuth to the nearest equivalent so we never spin the long way around.
		while (az - cur.az > Math.PI) az -= TWO_PI;
		while (az - cur.az < -Math.PI) az += TWO_PI;
		goal.az = az;
		goal.pol = preset.pol;
		goal.rad = Math.max(preset.rad, fitReach.value);
	}
	function setFocus(next: CameraFocus) {
		focusRef.value = next;
		applyFocus(next);
	}
	function resetCamera() {
		applyFocus(focusRef.value);
	}

	// ── Per-frame easing ───────────────────────────────────────────────────────────────
	const { onBeforeRender } = useLoop();
	onBeforeRender(({ delta }) => {
		// Critically damped-ish easing toward goal.
		const k = 1 - Math.exp(-delta * 6);
		cur.az += (goal.az - cur.az) * k;
		cur.pol += (goal.pol - cur.pol) * k;
		cur.rad += (goal.rad - cur.rad) * k;

		const sinPol = Math.sin(cur.pol);
		const cam = camera.value as THREE.PerspectiveCamera | undefined;
		if (!cam) return;
		cam.position.set(
			target.x + cur.rad * sinPol * Math.sin(cur.az),
			target.y + cur.rad * Math.cos(cur.pol),
			target.z + cur.rad * sinPol * Math.cos(cur.az),
		);
		cam.lookAt(target);
	});

	// Expose the current pose in studio coordinates (degrees).
	const pose = reactive({
		azimuth: 0,
		elevation: 0,
		reach: 14,
	});

	return {
		focus: focusRef,
		locked: lockedRef,
		pose,
		setFocus,
		resetCamera,
		applyFocus,
		_camera: cur,
		_goal: goal,
	};
}
