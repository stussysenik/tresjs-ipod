/**
 * studio-owned-finish — the render function takes OWNERSHIP of a clean export.
 *
 * Ported faithfully from the original's studio-owned-finish.ts (already framework-
 * free: no three, no React). Given the curated base rig + the chosen colours,
 * `deriveOwnedRig` returns a rig whose energy is reshaped so three invariants
 * always hold, for any colour × any motion:
 *
 *   I1  no specular crawl   — (applied at the material, see STEEL_ROUGHNESS_FLOOR)
 *   I2  always separated    — the silhouette always carries an edge against the stage
 *   I4  no crush / no wash   — near-black keeps form; near-white keeps hue
 *
 * Pure + framework-free: every output is a deterministic function of the inputs.
 */

import {
	cloneLightingConfig,
	type StudioLightingConfig,
} from './lighting';
import { relativeLuminance } from './color';

/**
 * Below this GGX roughness the steel back is a 1:1 mirror: a turntable's full 360°
 * azimuth then converts the camera's angular velocity directly into hotspots crawling
 * across the back. At 0.13 the GGX lobe is wide enough to low-pass those spots into
 * a smooth gradient while clearcoat keeps the wet polish.
 */
export const STEEL_ROUGHNESS_FLOOR = 0.13;

/** Factory stainless — the back's default when the caller leaves it unset. */
const FACTORY_STEEL = '#cfd3d7';

/** The chosen exterior colours that matter for the finish, plus the stage behind them. */
export interface DeviceColors {
	/** Front face / body (anodized aluminum albedo). */
	skin: string;
	/** Polished steel back; defaults to factory stainless. */
	back?: string;
	/** Stage / backdrop colour the device sits against. */
	stage: string;
}

/** Hermite smoothstep, clamped. edge0 < edge1. Returns 0 below edge0, 1 above edge1. */
function smoothstep(edge0: number, edge1: number, x: number): number {
	if (edge0 === edge1) return x < edge0 ? 0 : 1;
	const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
	return t * t * (3 - 2 * t);
}

/** Stage darkness thresholds — below LIGHT_STAGE we separate with a rim, above we deepen the panel. */
const DARK_STAGE = 0.45;
const LIGHT_STAGE = 0.6;
/** How close (in luma) a surface must get to the stage before the proximity ramp kicks in fully. */
const PROXIMITY_SPAN = 0.35;

/**
 * Reshape a curated rig so the chosen colours export cleanly. Returns a NEW config
 * (the base is never mutated) so the same call drives both the live preview and
 * the offline export — WYSIWYG by construction.
 */
export function deriveOwnedRig(
	base: StudioLightingConfig,
	colors: DeviceColors,
): StudioLightingConfig {
	const rig = cloneLightingConfig(base);
	const stageLum = relativeLuminance(colors.stage);
	const faceLum = relativeLuminance(colors.skin);
	const backLum = relativeLuminance(colors.back ?? FACTORY_STEEL);

	// ── I2 separation ─────────────────────────────────────────────────────────────────────
	// `proximity` ∈ [0,1]: 0 when the nearest-in-tone exterior surface is comfortably
	// distinct from the stage, ramping to 1 as it converges on the stage's own luma.
	if (stageLum < DARK_STAGE) {
		// Dark stage → a dark device dissolves into it. Lift the cool separation rim.
		const darkest = Math.min(faceLum, backLum);
		const proximity = 1 - smoothstep(0, PROXIMITY_SPAN, Math.abs(darkest - stageLum));
		rig.rim.intensity *= 1 + 0.7 * proximity;
	} else if (stageLum > LIGHT_STAGE) {
		// Light stage → a light device bleeds into it. Deepen the dark contrast panel
		// the metal mirrors so the silhouette gains a defining dark reflection.
		const lightest = Math.max(faceLum, backLum);
		const proximity = 1 - smoothstep(0, PROXIMITY_SPAN, Math.abs(lightest - stageLum));
		const panel = rig.env.softboxes.find((s) => relativeLuminance(s.color) < 0.08);
		if (panel) panel.intensity *= 1 + 0.8 * proximity;
	}

	// ── I4 no crush / no wash ─────────────────────────────────────────────────────────────
	// Near-black face: raise the fill + ambient floor so the shadow side reads as lit
	// dark metal with form, not a dead black blob.
	const darkLift = 1 - smoothstep(0, 0.18, faceLum);
	rig.fill.intensity *= 1 + 0.4 * darkLift;
	rig.ambient.intensity *= 1 + 0.5 * darkLift;

	// Near-white face: trim the key + env a touch so the broad face reads as clean
	// white with a hint of gradient, rather than clipping its hue flat.
	const whiteTrim = smoothstep(0.82, 1, faceLum);
	rig.key.intensity *= 1 - 0.18 * whiteTrim;
	rig.env.intensity *= 1 - 0.12 * whiteTrim;

	return rig;
}
