/**
 * useStudioCamera — custom spherical orbit/dolly rig.
 *
 * Ported faithfully from the original's OrbitRig. The original deliberately does
 * NOT use OrbitControls — it programs the camera in studio coordinates (azimuth,
 * elevation, reach) with focus presets, responsive fit, and critically damped
 * easing toward a goal. This composable replicates that core behavior for TresJS:
 *
 *   • spherical goal (az/pol/rad) eased toward each frame
 *   • pointer drag → azimuth/pol, wheel → dolly (reach)
 *   • focus presets (product/front/back) with azimuth unwrapping
 *   • responsive fit floor so the device never crops on narrow viewports
 *
 * Call this from inside a TresCanvas child (it uses useTres + useLoop).
 *
 * BRIDGE — the goal/pose live in the Pinia store's `camera` slice, the single
 * source of truth on both sides of the canvas boundary:
 *   • pointer drag + wheel write the goal straight to the store (high-frequency,
 *     session-transient — never persisted, so no localStorage churn);
 *   • the UI steppers + focus toggles write the store goal too;
 *   • each frame we read the goal in (degrees → spherical), ease toward it, and
 *     publish the live pose back (spherical → degrees) for the UI readout.
 * Same bridge pattern as the DOM overlays — no prop drilling across the canvas.
 */
import { ref, onUnmounted, watch } from 'vue';
import * as THREE from 'three';
import { useTres, useLoop } from '@tresjs/core';
import { useIpodStore } from '~/stores/ipod';

export type CameraFocus = 'product' | 'front' | 'back';

interface Spherical {
	az: number; // radians, plan view
	pol: number; // radians, polar from +Y
	rad: number; // reach / dolly distance
}

const TWO_PI = Math.PI * 2;
const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

/** Default framing per focus — azimuth/reach in the units the store uses (degrees / world units). */
const FOCUS_PRESETS: Record<CameraFocus, { azimuth: number; elevation: number; reach: number }> = {
	product: { azimuth: 24, elevation: 10, reach: 14 }, // gentle 3/4
	front: { azimuth: 0, elevation: 0, reach: 13 }, // dead-on
	back: { azimuth: 180, elevation: 0, reach: 13 }, // behind
};

export function useStudioCamera(initialFocus: CameraFocus = 'product') {
	const store = useIpodStore();
	const { camera, renderer, sizes } = useTres();

	const focusRef = ref(initialFocus);
	const lockedRef = ref(store.camera.locked);

	// Eased spherical state starts from the hydrated goal.
	const g = store.camera.goal;
	const cur: Spherical = {
		az: g.azimuth * RAD,
		pol: (90 - g.elevation) * RAD,
		rad: g.reach + 5,
	};
	const target = new THREE.Vector3(0, 0, 0);

	// Responsive fit floor — recomputed on resize.
	const fitReach = ref(g.reach);
	function recomputeFit() {
		const cam = camera.value as THREE.PerspectiveCamera | undefined;
		if (!cam) return;
		const tanHalf = Math.tan((cam.fov * Math.PI) / 360);
		const aspect = sizes.width.value / Math.max(1, sizes.height.value);
		const HALF_H = 3.6;
		const HALF_W = 2.55;
		const fit = Math.max(HALF_H / tanHalf, HALF_W / (tanHalf * aspect));
		fitReach.value = THREE.MathUtils.clamp(fit, 5.5, 22);
	}
	recomputeFit();

	// ── Pointer / wheel input → writes the store goal directly ─────────────────────────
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
		const goal = store.camera.goal;
		store.setCameraGoal({
			azimuth: goal.azimuth - dx * 0.35,
			elevation: THREE.MathUtils.clamp(goal.elevation + dy * 0.35, -30, 80),
		});
	}
	function onPointerUp() {
		dragging.value = false;
	}
	function onWheel(e: WheelEvent) {
		if (lockedRef.value) return;
		e.preventDefault();
		const goal = store.camera.goal;
		store.setCameraGoal({ reach: THREE.MathUtils.clamp(goal.reach + e.deltaY * 0.012, 5.5, 22) });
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
		let az = preset.azimuth;
		// Unwrap azimuth to the nearest equivalent so we never spin the long way around.
		while (az - store.camera.goal.azimuth > 180) az -= 360;
		while (az - store.camera.goal.azimuth < -180) az += 360;
		store.setCameraGoal({
			azimuth: az,
			elevation: preset.elevation,
			reach: Math.max(preset.reach, fitReach.value),
		});
	}
	function setFocus(next: CameraFocus) {
		focusRef.value = next;
		store.setCameraFocus(next);
		applyFocus(next);
	}
	function resetCamera() {
		applyFocus(focusRef.value);
	}

	// Sync store → rig for lock + focus (UI toggles these in the store).
	watch(
		() => store.camera.locked,
		(v) => (lockedRef.value = v),
	);
	watch(
		() => store.camera.focus,
		(f) => {
			focusRef.value = f;
			applyFocus(f);
		},
	);

	// ── Per-frame easing ───────────────────────────────────────────────────────────────
	const { onBeforeRender } = useLoop();
	onBeforeRender(({ delta }) => {
		// Pull the latest goal from the store (drag/steppers/focus all write there).
		const gLat = store.camera.goal;
		const goal: Spherical = {
			az: gLat.azimuth * RAD,
			pol: (90 - gLat.elevation) * RAD,
			rad: THREE.MathUtils.clamp(gLat.reach, 5.5, 22),
		};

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

		// Publish the live pose back to the store (degrees) for the UI readout.
		store.camera.pose.azimuth = Math.round(cur.az * DEG);
		store.camera.pose.elevation = Math.round(90 - cur.pol * DEG);
		store.camera.pose.reach = Math.round(cur.rad * 10) / 10;
	});

	return {
		focus: focusRef,
		locked: lockedRef,
		pose: store.camera.pose,
		setFocus,
		resetCamera,
		applyFocus,
		_camera: cur,
	};
}
