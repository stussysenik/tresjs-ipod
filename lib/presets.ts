/**
 * iPod Classic mechanical ground truth + hardware presets.
 *
 * Ported faithfully from the original's ipod-classic-presets.ts. The millimetre
 * tokens (IPOD_CLASSIC_MM) are derived from Apple's own engineering drawing — they
 * are the dimensional authority every other module projects from.
 *
 * NOTE: this is a LEAN port for the 3D studio. Pure-2D UI tokens (font sizes,
 * artwork columns, progress-bar padding) are intentionally omitted — the in-scene
 * screen and wheel geometry is projected from dimensions, not transcribed.
 */

import type { IpodHardwarePresetId } from './types';
import { DEFAULT_BACKDROP_COLOR, DEFAULT_SHELL_COLOR } from './color';

// ─── Mechanical Ground Truth (millimetres) ──────────────────────────────────────────
//
// Derived from Apple's "iPod classic 160GB / 80GB Dimensional Drawing", Case Design
// Guidelines for Apple Devices, Release R11, Figures 3-53/3-54. Printed dimensions
// read straight off the drawing:
//   body        61.8 × 103.5, face plate step 0.4 proud of the steel rim
//   screen      aperture 52.0 × 39.5, aperture CENTRE 24.7 below the top edge
//   click wheel Ø38.0, centre 30.4 above the bottom edge, on the width centreline
//   button      Ø13.7, concentric with the wheel
//
// The relationship that makes the face read "Apple": the screen aperture reveal is
// EQUAL on top and sides — (61.8 − 52.0)/2 = 4.9 ≈ 24.7 − 39.5/2 = 4.95.
export const IPOD_CLASSIC_MM = {
	body: {
		width: 61.8,
		height: 103.5,
		cornerRadius: 6.4,
		depthThin: 10.5,
		depthThick: 13.5,
		faceStep: 0.4,
	},
	screen: {
		apertureWidth: 52.0,
		apertureHeight: 39.5,
		apertureCenterFromTop: 24.7,
		cornerRadius: 3.0,
	},
	wheel: { diameter: 38.0, buttonDiameter: 13.7, centerFromBottom: 30.4 },
	top: {
		headphoneJack: { centerFromLeft: 8.1, boreDiameter: 3.5 },
		holdSwitch: { slotNearFromRight: 9.5, slotFarFromRight: 20.2, slotWidth: 1.8 },
	},
	bottom: {
		dockConnector: { width: 21.8, height: 2.8 },
	},
} as const;

/** Round to 0.1px — keeps drawing precision without noisy long fractions. */
const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Project the millimetre ground truth into preset pixel tokens at a given shell height.
 * The single mm→px bridge for the FACE GEOMETRY (shell outline, screen aperture,
 * wheel circles, and the box-model seats between them).
 */
function machinedGeometry(shellHeightPx: number) {
	const mm = IPOD_CLASSIC_MM;
	const px = (v: number) => (v * shellHeightPx) / mm.body.height;

	const apertureTopMm = mm.screen.apertureCenterFromTop - mm.screen.apertureHeight / 2;
	const sideRevealMm = (mm.body.width - mm.screen.apertureWidth) / 2;
	const wheelTopFromTopMm =
		mm.body.height - mm.wheel.centerFromBottom - mm.wheel.diameter / 2;
	const apertureBottomMm = apertureTopMm + mm.screen.apertureHeight;

	const radius = r1(px(mm.body.cornerRadius));
	const outerRadius = r1(px(mm.screen.cornerRadius));
	return {
		shell: {
			width: r1(px(mm.body.width)),
			height: shellHeightPx,
			radius,
			innerRadius: r1(radius - 1),
			paddingX: r1(px(sideRevealMm)),
			paddingTop: r1(px(apertureTopMm)),
			paddingBottom: r1(px(mm.wheel.centerFromBottom - mm.wheel.diameter / 2)),
			controlMarginTop: r1(px(wheelTopFromTopMm - apertureBottomMm)),
		},
		screen: {
			frameWidth: r1(px(mm.screen.apertureWidth)),
			frameHeight: r1(px(mm.screen.apertureHeight)),
			outerRadius,
			innerRadius: outerRadius,
		},
		wheel: {
			size: r1(px(mm.wheel.diameter)),
			centerSize: r1(px(mm.wheel.buttonDiameter)),
		},
	};
}

// The canonical 6G face at the two shell scales the presets use.
const GEOMETRY_580 = machinedGeometry(580);
const GEOMETRY_620 = machinedGeometry(620);

export interface IpodClassicPresetDefinition {
	id: IpodHardwarePresetId;
	label: string;
	shortLabel: string;
	yearLabel: string;
	notes: string;
	/** Engraved/advertised storage of this hardware revision, e.g. "160GB". */
	capacityLabel: number;
	/** True chassis depth in millimetres — drives the 3D body thickness per revision. */
	depthMm: number;
	defaultShellColor: string;
	defaultBackdropColor: string;
	/** Optional curated wheel colours (win over deriveWheelColors when present). */
	defaultRingColor?: string;
	defaultCenterColor?: string;
}

export const DEFAULT_HARDWARE_PRESET_ID: IpodHardwarePresetId = 'classic-2008-black';

export const IPOD_CLASSIC_PRESETS: readonly IpodClassicPresetDefinition[] = [
	{
		id: 'classic-2007',
		label: 'Classic 2007 · 6th Gen',
		shortLabel: '2007',
		yearLabel: '2007',
		capacityLabel: 160,
		notes: 'Original all-metal iPod classic launch proportions.',
		depthMm: IPOD_CLASSIC_MM.body.depthThick,
		defaultShellColor: DEFAULT_SHELL_COLOR,
		defaultBackdropColor: DEFAULT_BACKDROP_COLOR,
	},
	{
		id: 'classic-2008',
		label: 'Classic 2008 · 6.5 Gen',
		shortLabel: '2008',
		yearLabel: '2008',
		capacityLabel: 120,
		notes: 'The refined 120GB revision.',
		depthMm: IPOD_CLASSIC_MM.body.depthThin,
		defaultShellColor: '#E8E8E8',
		defaultBackdropColor: DEFAULT_BACKDROP_COLOR,
	},
	{
		id: 'classic-2008-black',
		label: 'Classic 2008 · Black',
		shortLabel: '2008 Black',
		yearLabel: '2008',
		capacityLabel: 120,
		notes: 'Black version of the 120GB revision.',
		depthMm: IPOD_CLASSIC_MM.body.depthThin,
		defaultShellColor: '#1b1818',
		// The canonical "Noir" stage — the studio's signature blue field.
		defaultBackdropColor: '#0048FF',
		// Hand-tuned wheel: derivation lands too close to the case — lifted to keep
		// the wheel a distinct part.
		defaultRingColor: '#313030',
		defaultCenterColor: '#141212',
	},
	{
		id: 'classic-2008-silver',
		label: 'Classic 2008 · Silver',
		shortLabel: '2008 Silver',
		yearLabel: '2008',
		capacityLabel: 120,
		notes: 'Silver version of the 120GB revision.',
		depthMm: IPOD_CLASSIC_MM.body.depthThin,
		defaultShellColor: '#E8E8E8',
		defaultBackdropColor: DEFAULT_BACKDROP_COLOR,
	},
	{
		id: 'classic-2009',
		label: 'Classic 2009 · Late 160GB',
		shortLabel: '2009',
		yearLabel: '2009',
		capacityLabel: 160,
		notes: 'Late thin revision with tighter wheel.',
		depthMm: IPOD_CLASSIC_MM.body.depthThin,
		defaultShellColor: '#F7F7F7',
		defaultBackdropColor: DEFAULT_BACKDROP_COLOR,
	},
] as const;

const PRESET_LOOKUP = new Map(IPOD_CLASSIC_PRESETS.map((preset) => [preset.id, preset]));

export function getIpodClassicPreset(presetId: IpodHardwarePresetId): IpodClassicPresetDefinition {
	return PRESET_LOOKUP.get(presetId) ?? PRESET_LOOKUP.get(DEFAULT_HARDWARE_PRESET_ID)!;
}

/** The shell geometry tokens a preset resolves to (2009 uses the larger scale). */
export function presetShellGeometry(preset: IpodClassicPresetDefinition) {
	return preset.id === 'classic-2009' ? GEOMETRY_620.shell : GEOMETRY_580.shell;
}

export function presetScreenGeometry(preset: IpodClassicPresetDefinition) {
	return preset.id === 'classic-2009' ? GEOMETRY_620.screen : GEOMETRY_580.screen;
}

export function presetWheelGeometry(preset: IpodClassicPresetDefinition) {
	return preset.id === 'classic-2009' ? GEOMETRY_620.wheel : GEOMETRY_580.wheel;
}
