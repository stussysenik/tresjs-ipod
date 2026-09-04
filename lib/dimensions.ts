/**
 * Derives 3D scene geometry from the canonical preset tokens.
 *
 * Ported faithfully from the original's ipod-3d-dimensions.ts. This is the single
 * bridge that maps 2D preset pixels into Three.js world units so the 3D model is a
 * true projection of the design rather than a hand-tuned approximation.
 *
 * Depth is the one dimension the 2D presets cannot encode (a flat design has no
 * thickness), so we recover it from the real iPod classic physical ratio.
 */

import { IPOD_CLASSIC_MM, getIpodClassicPreset } from './presets';
import {
	presetShellGeometry,
	presetScreenGeometry,
	presetWheelGeometry,
	type IpodClassicPresetDefinition,
} from './presets';

// Scene anchor: the device body height in world units. Chosen so the default
// camera framing stays stable across presets — everything else scales from it.
export const SCENE_HEIGHT = 6.25;

// Real iPod classic body height — the mm→world anchor.
const PHYSICAL_HEIGHT_MM = 103.5;

// The touch annulus's inner edge is seated just inside the select button so the
// button laps slightly over it — one clean disc in the ring, no deep recessed
// groove pooling into a hard black moat.
const WHEEL_INNER_TO_BUTTON = 0.92; // annulus inner radius ÷ select-button radius

export interface Ipod3DDimensions {
	/** World units per preset pixel — the master conversion factor. */
	unit: number;
	width: number;
	height: number;
	depth: number;
	radius: number;
	/** Parting-seam inset where the aluminum face seats into the steel lip. */
	seam: number;
	screenW: number;
	screenH: number;
	screenRadius: number;
	/** Screen center Y, derived from the 2D shell padding + screen layout. */
	screenCenterY: number;
	wheelOuterR: number;
	wheelInnerR: number;
	centerR: number;
	/** Wheel center Y, derived from the 2D control margin + shell layout. */
	wheelCenterY: number;
	/** Pixel dimensions of the live HTML overlays (match the 2D components 1:1). */
	screenHtmlPx: { width: number; height: number };
	wheelHtmlPx: { width: number; height: number };
	/** World units per millimetre — for chassis features dimensioned in mm on the drawing. */
	mmToWorld: number;
	/**
	 * Chassis edge features (headphone jack, hold switch, dock connector), projected
	 * from the drawing's mm callouts into world units. X is signed from the body
	 * centreline; each feature is a recess seated FLUSH on the top (+y) or bottom (−y) wall.
	 */
	ports: {
		jack: { centerX: number; radius: number };
		hold: { centerX: number; length: number; width: number };
		dock: { length: number; width: number };
	};
}

/**
 * Project a preset's 2D tokens into the 3D scene.
 *
 * Vertical placement mirrors the 2D shell box model exactly: the screen sits
 * below the top padding and the wheel sits below the screen by the control
 * margin, so the 3D layout lines up with what the 2D workbench renders.
 */
export function deriveIpod3DDimensions(
	preset: IpodClassicPresetDefinition,
): Ipod3DDimensions {
	const shell = presetShellGeometry(preset);
	const screen = presetScreenGeometry(preset);
	const wheel = presetWheelGeometry(preset);
	const unit = SCENE_HEIGHT / shell.height;

	const halfH = shell.height / 2;

	// Screen vertical center (px from shell center, +y up), then → world units.
	const screenCenterPx = halfH - shell.paddingTop - screen.frameHeight / 2;

	// ── Wheel circles, projected straight from the 2D wheel tokens ──
	const wheelDiameterPx = wheel.size;
	const wheelOuterR = (wheelDiameterPx / 2) * unit;
	const centerR = (wheel.centerSize / 2) * unit;
	const wheelInnerR = centerR * WHEEL_INNER_TO_BUTTON;

	// Seat the wheel the 2D way: a fixed control-margin gap below the screen (NOT
	// centered in the open region, which floated it low and opened a dead band
	// right under the screen). This lands the center at ~0.74H — the real face.
	const wheelTopPx = halfH - shell.paddingTop - screen.frameHeight - shell.controlMarginTop;
	const wheelCenterPx = wheelTopPx - wheelDiameterPx / 2;

	// ── Chassis edge features — straight mm→world projection ──
	const mmToWorld = SCENE_HEIGHT / PHYSICAL_HEIGHT_MM;
	const halfWmm = IPOD_CLASSIC_MM.body.width / 2;
	const { headphoneJack, holdSwitch } = IPOD_CLASSIC_MM.top;
	const { dockConnector } = IPOD_CLASSIC_MM.bottom;
	const holdCenterFromRightMm =
		(holdSwitch.slotNearFromRight + holdSwitch.slotFarFromRight) / 2;

	return {
		unit,
		mmToWorld,
		ports: {
			jack: {
				centerX: (headphoneJack.centerFromLeft - halfWmm) * mmToWorld,
				radius: (headphoneJack.boreDiameter / 2) * mmToWorld,
			},
			hold: {
				centerX: (halfWmm - holdCenterFromRightMm) * mmToWorld,
				length:
					(holdSwitch.slotFarFromRight - holdSwitch.slotNearFromRight) * mmToWorld,
				width: holdSwitch.slotWidth * mmToWorld,
			},
			dock: {
				length: dockConnector.width * mmToWorld,
				width: dockConnector.height * mmToWorld,
			},
		},
		width: shell.width * unit,
		height: SCENE_HEIGHT,
		// True chassis depth per hardware revision (the 2007 160GB is the thick body).
		depth: SCENE_HEIGHT * (preset.depthMm / PHYSICAL_HEIGHT_MM),
		radius: shell.radius * unit,
		// Hairline parting line where the aluminum face meets the steel edge.
		seam: (0.35 / PHYSICAL_HEIGHT_MM) * SCENE_HEIGHT,
		screenW: screen.frameWidth * unit,
		screenH: screen.frameHeight * unit,
		screenRadius: screen.outerRadius * unit,
		screenCenterY: screenCenterPx * unit,
		wheelOuterR,
		wheelInnerR,
		centerR,
		wheelCenterY: wheelCenterPx * unit,
		screenHtmlPx: { width: screen.frameWidth, height: screen.frameHeight },
		wheelHtmlPx: { width: wheelDiameterPx, height: wheelDiameterPx },
	};
}

/** Convenience: derive dimensions directly from a preset id. */
export function dimensionsForPresetId(presetId: string): Ipod3DDimensions {
	return deriveIpod3DDimensions(getIpodClassicPreset(presetId as never));
}
