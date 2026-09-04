/**
 * Studio camera — a designer-facing language for the camera rig.
 *
 * Ported faithfully from the original's studio-camera.ts (already framework-free:
 * no React, no three beyond THREE.Vector3/MathUtils). A motion-control product rig
 * isn't programmed in raw XYZ; it's programmed in terms of what's framed (the
 * TARGET) and where the head sits relative to it. We mirror that with three
 * intuitive dials, so "az 24°, elev 12°, reach 14" describes a pose the way a
 * DP would say it.
 *
 *   • azimuth   — the plan-view dial ("from the top", looking straight down +Y).
 *                 0° = dead front (+Z). Positive swings the camera toward +X.
 *   • elevation — height angle above the turntable plane. 0° = eye-level/equator;
 *                 positive cranes up and looks DOWN onto the device.
 *   • reach     — distance from the target = apparent size (the dolly axis).
 *   • target    — the world point the lens is locked onto.
 */

import * as THREE from 'three';

export interface StudioPose {
	/** Plan-view dial, degrees. 0 = dead front (+Z); + swings toward +X (frame-right). */
	azimuth: number;
	/** Height angle above the equator, degrees. 0 = eye-level; + cranes down onto it. */
	elevation: number;
	/** Distance from target = apparent size (dolly). */
	reach: number;
	/** World point the camera frames. */
	target: [number, number, number];
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export const DEFAULT_TARGET: [number, number, number] = [0, 0, 0];

/** Studio pose → world-space camera position. */
export function poseToPosition(p: StudioPose, out = new THREE.Vector3()): THREE.Vector3 {
	const az = p.azimuth * DEG2RAD;
	const el = p.elevation * DEG2RAD;
	const cosEl = Math.cos(el);
	return out.set(
		p.target[0] + p.reach * cosEl * Math.sin(az),
		p.target[1] + p.reach * Math.sin(el),
		p.target[2] + p.reach * cosEl * Math.cos(az),
	);
}

/** World-space camera position + target → studio pose (inverse of poseToPosition). */
export function positionToPose(
	position: THREE.Vector3,
	target: [number, number, number] = DEFAULT_TARGET,
): StudioPose {
	const dx = position.x - target[0];
	const dy = position.y - target[1];
	const dz = position.z - target[2];
	const reach = Math.hypot(dx, dy, dz) || 1e-6;
	return {
		azimuth: Math.atan2(dx, dz) * RAD2DEG,
		elevation: Math.asin(THREE.MathUtils.clamp(dy / reach, -1, 1)) * RAD2DEG,
		reach,
		target,
	};
}

/** Smootherstep S-curve — eased accel + decel, flat derivative at both ends. */
export function easeInOut(t: number): number {
	const x = THREE.MathUtils.clamp(t, 0, 1);
	return x * x * x * (x * (x * 6 - 15) + 10);
}

/**
 * How a clip threads time through a move.
 *   • loop      — phase ramps 0→1 (and wraps); seamless because each move's
 *                 generator closes on the hero pose.
 *   • boomerang — phase ping-pongs 0→1→0; the IG "boomerang" signature. Smoothed
 *                 so the turnaround has no velocity snap.
 *   • hold      — no motion; the camera rests on the composed hero pose.
 */
export type LoopStyle = 'loop' | 'boomerang' | 'hold';

/**
 * Smooth ping-pong: each unit interval of `x` maps 0 → 1 → 0. We build a raw
 * triangle then ease it, which makes the curve C¹-continuous everywhere —
 * including the turnaround at the peak. At every INTEGER `x` the curve returns
 * exactly to 0 (the hero pose), so a boomerang clip closes on the seam.
 */
export function pingPong(x: number): number {
	const f = x - Math.floor(x); // unit phase ∈ [0,1)
	const tri = f < 0.5 ? f * 2 : 2 - f * 2; // triangle 0→1→0
	return easeInOut(tri);
}

// ─── Moves ─────────────────────────────────────────────────────────────────────────
// Each move maps loop time t ∈ [0,1) to a pose, anchored on a `hero` framing (the
// pose the user composed). Phases are whole turns of sin/cos so pose(1) === pose(0)
// — derivatives included — giving a seam-free IG loop with no first/last-frame pop.

export type CameraMove = 'orbit' | 'robo' | 'turntable' | 'sweep' | 'crane';

export interface MoveSpec {
	id: CameraMove;
	label: string;
	hint: string;
}

export const CAMERA_MOVES: readonly MoveSpec[] = [
	{ id: 'orbit', label: 'Orbit', hint: 'gentle 3/4 sway' },
	{ id: 'turntable', label: 'Turntable', hint: 'Z-axis 360 spin' },
	{ id: 'sweep', label: 'Sweep', hint: 'overhead arc' },
	{ id: 'robo', label: 'Robo', hint: 'diagonal dolly' },
	{ id: 'crane', label: 'Crane', hint: 'robotic lift arc' },
] as const;

/**
 * Natural cycle time per move, in seconds — the length of ONE satisfying loop
 * of the motion at IG cadence. A clip of any length repeats this cycle a whole
 * number of times rather than stretching a single loop across the whole duration.
 */
export const MOVE_CYCLE_SECONDS: Record<CameraMove, number> = {
	orbit: 5,
	turntable: 6,
	sweep: 7,
	robo: 6,
	crane: 8,
};

/**
 * How many whole motion cycles fill a clip of `durationSec`. Rounded to the
 * nearest integer (min 1) so a 30s turntable spins ~5× and a 60s ~10× — a crisp,
 * constant cadence at any length — while the INTEGER count guarantees the global
 * progress maps phase 0 → 1 → 0, i.e. pose(end) === pose(start): a seam-free IG
 * loop with no first/last-frame pop.
 *
 * `speed` scales the cadence directly (2× → twice the cycles) without touching
 * the clip length. `loop` halves the count for a boomerang, because one boomerang
 * cycle is a ROUND-TRIP and so covers twice the path of a one-way loop.
 */
export function cyclesForDuration(
	move: CameraMove,
	durationSec: number,
	speed = 1,
	loop: LoopStyle = 'loop',
): number {
	const raw = (durationSec * speed) / MOVE_CYCLE_SECONDS[move];
	return Math.max(1, Math.round(loop === 'boomerang' ? raw / 2 : raw));
}

/**
 * Map global clip progress `p ∈ [0,1)` to the per-cycle phase a pose generator
 * expects, repeating `cycles` whole loops. At p=1 the phase is `cycles % 1 === 0`,
 * so the export's final frame sits just shy of the seam and the loop closes
 * cleanly back onto the hero pose.
 */
export function phaseForProgress(p: number, cycles: number, loop: LoopStyle = 'loop'): number {
	const x = p * cycles;
	return loop === 'boomerang' ? pingPong(x) : x % 1;
}

/**
 * The base orbit: a gentle multi-axis sway centered on the hero framing —
 * the product at rest, barely breathing. Tight dolly keeps the device the
 * same apparent size through the loop so it reads as one clean shot.
 */
export function orbitPose(t: number, hero: StudioPose): StudioPose {
	const phase = t * Math.PI * 2;
	return {
		azimuth: hero.azimuth + 17 * Math.sin(phase),
		elevation: hero.elevation - 2 * Math.cos(phase),
		reach: hero.reach + 0.25 - 0.4 * Math.cos(phase),
		target: hero.target,
	};
}

/**
 * Robo diagonal dolly — the cinebot look. Azimuth and elevation sweep IN PHASE,
 * so the device tracks corner-to-corner across the 9:16 frame instead of a flat
 * left/right pan. A dolly breathes closest at the hero beat (t=0/1) and eases
 * back mid-loop, raking the studio light down the chrome edge as it goes.
 */
export function roboDiagonalPose(t: number, hero: StudioPose): StudioPose {
	const phase = t * Math.PI * 2;
	const sweep = Math.sin(phase);
	return {
		azimuth: hero.azimuth + 18 * sweep,
		elevation: hero.elevation + 8 * sweep,
		reach: hero.reach + 0.9 - 0.9 * Math.cos(phase),
		target: hero.target,
	};
}

/**
 * Turntable — classic Z-axis product spin. A constant 360°/loop azimuth rotation
 * is the backbone — naturally seamless because 360° = 0° at the seam. A gentle
 * elevation nod and subtle dolly breathe add organic weightlessness.
 */
export function turntablePose(t: number, hero: StudioPose): StudioPose {
	const phase = t * Math.PI * 2;
	return {
		azimuth: hero.azimuth + 360 * t,
		elevation: hero.elevation + 4 * Math.sin(phase),
		reach: hero.reach + 0.5 - 0.5 * Math.cos(phase),
		target: hero.target,
	};
}

/**
 * Sweep — a cinema overhead arc that cranes the camera up in a single clean
 * vertical pass, showing the device from eye-level → top-down → eye-level.
 * Elevation swings ~28°; dolly breathes only ±0.8 units so the product retains
 * its form proportions through the full arc.
 */
export function sweepPose(t: number, hero: StudioPose): StudioPose {
	const phase = t * Math.PI * 2;
	return {
		azimuth: hero.azimuth + 5 * Math.sin(phase),
		elevation: hero.elevation + 28 * Math.sin(phase),
		reach: hero.reach + 0.8 - 0.8 * Math.cos(phase),
		target: hero.target,
	};
}

/**
 * Crane — the MKBHD-style robotic cinebot move. The arm arcs laterally (±24°)
 * while the lens cranes up and settles back; a second-harmonic elevation term
 * gives the cinebot's signature "lift → hover → descend" beat within ONE loop,
 * and a precise dolly breathes in and out at the crest. Statelier than `robo`
 * (8s natural cycle): a deliberate, mechanical glide.
 */
export function cranePose(t: number, hero: StudioPose): StudioPose {
	const phase = t * Math.PI * 2;
	const arc = Math.sin(phase);
	return {
		azimuth: hero.azimuth + 24 * arc,
		elevation: hero.elevation + 16 * arc + 6 * Math.sin(2 * phase),
		reach: hero.reach + 1.1 - 1.1 * Math.cos(phase),
		target: hero.target,
	};
}

/** Resolve a move id to its pose generator. */
export function poseForMove(move: CameraMove, t: number, hero: StudioPose): StudioPose {
	switch (move) {
		case 'turntable':
			return turntablePose(t, hero);
		case 'sweep':
			return sweepPose(t, hero);
		case 'robo':
			return roboDiagonalPose(t, hero);
		case 'crane':
			return cranePose(t, hero);
		default:
			return orbitPose(t, hero);
	}
}

// ─── Authoring guards ────────────────────────────────────────────────────────────────

export const REACH_RANGE: readonly [number, number] = [5.5, 19];
export const ELEVATION_RANGE: readonly [number, number] = [-78, 78];

export function clampPose(p: StudioPose): StudioPose {
	return {
		azimuth: p.azimuth,
		elevation: THREE.MathUtils.clamp(p.elevation, ELEVATION_RANGE[0], ELEVATION_RANGE[1]),
		reach: THREE.MathUtils.clamp(p.reach, REACH_RANGE[0], REACH_RANGE[1]),
		target: p.target,
	};
}

/** The default hero pose — a gentle 3/4 product framing. */
export const HERO_POSE: StudioPose = {
	azimuth: 24,
	elevation: 12,
	reach: 14,
	target: [0, 0, 0],
};
