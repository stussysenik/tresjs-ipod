/**
 * Mechanical geometry helpers for the iPod model.
 *
 * Ported faithfully from the original's three-d-ipod.tsx. These build the
 * datum-referenced machined form: rounded-rect profiles, clearance-fit apertures,
 * and the front-to-back z-layer stack. Pure three.js — no Vue, no framework.
 */

import * as THREE from 'three';

/** Trace a rounded rectangle into a THREE.Shape (centred at cx, cy). */
export function drawRoundedRect(
	p: THREE.Shape | THREE.Path,
	cx: number,
	cy: number,
	w: number,
	h: number,
	r: number,
) {
	const x = cx - w / 2;
	const y = cy - h / 2;
	const rr = Math.min(r, w / 2, h / 2);
	p.moveTo(x + rr, y);
	p.lineTo(x + w - rr, y);
	p.quadraticCurveTo(x + w, y, x + w, y + rr);
	p.lineTo(x + w, y + h - rr);
	p.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
	p.lineTo(x + rr, y + h);
	p.quadraticCurveTo(x, y + h, x, y + h - rr);
	p.lineTo(x, y + rr);
	p.quadraticCurveTo(x, y, x + rr, y);
}

/**
 * A flat plane whose corners are rounded to `r` — the screen's LCD and glass
 * layers, so they share the exact corner radius of the aperture/content instead
 * of being square planes that poke their corners past the rounded screen.
 *
 * ShapeGeometry assigns UVs in shape-space, so we remap them to 0..1 across the
 * bounding box — that keeps the LCD shader's vUv and the baked Now-Playing
 * texture mapping across the full plane.
 */
export function roundedPlaneGeometry(
	w: number,
	h: number,
	r: number,
	curveSegments = 48,
): THREE.ShapeGeometry {
	const shape = new THREE.Shape();
	drawRoundedRect(shape, 0, 0, w, h, r);
	const geo = new THREE.ShapeGeometry(shape, curveSegments);
	const pos = geo.attributes.position;
	const uv = geo.attributes.uv;
	for (let i = 0; i < pos.count; i++) {
		uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
	}
	uv.needsUpdate = true;
	return geo;
}

// ─── Mechanical Datum & Tolerance Reference ────────────────────────────────────────
//
// DATUMS (the reference planes every feature is measured from):
//   • DATUM A — the front face plane, at z = +depth/2. Every Z offset in zLayers()
//     is a signed distance from this datum: +out toward the lens, −in toward the back.
//   • DATUM B — the wheel-bore axis (the z-axis through x=0, y=wheelCenterY). The
//     touch ring, select button, and the bore cut in the face are all CONCENTRIC to
//     it, so the wheel reads as one true disc with no eccentric moat.
//   • The screen aperture is concentric to the LCD's own centre (y=screenCenterY);
//     the bezel mask, glass, and lit plane share that axis.
//
// EDGE BREAKS — no real machined edge is a zero-radius knife:
//   • FILLET  — a rounded edge (the steel back's deep-drawn roll-over the sides).
//   • CHAMFER — a flat angled cut (the crisp hairline break around the screen
//     aperture and wheel bore in the anodized face).
//
// FITS / CLEARANCE — a cut pocket is opened slightly larger than the part that
// seats into it (the screen/wheel sit in their bores with a hairline gap).

export const MECHANICAL = {
	/** Steel back roll-over: a forming fillet capped at this radius, else floors at body·ratio. */
	bodyFilletMax: 0.05,
	bodyFilletDepthRatio: 0.1,
	/** Lateral fillet size of the back's deep-drawn edge. */
	bodyFillet: 0.03,
	/** Crisp hairline chamfer that breaks the screen-aperture and wheel-bore edges of the face. */
	faceChamfer: { thickness: 0.006, size: 0.005 },
	/** Plate thickness of the extruded aluminium face. */
	facePlateDepth: 0.05,
	/** Edge break on the matte bezel mask. */
	bezelEdgeBreak: 0.004,
	/**
	 * Clearance fit: how much larger the cut aperture is than the part that seats
	 * in it. A true hairline — ≈0.2mm in world units (1mm ≈ 0.0604), not a visible gap.
	 */
	screenApertureClearance: 0.012,
	wheelBoreClearance: 0.014,
	/**
	 * How far a chassis-edge port face floats off its wall — z-fighting clearance
	 * ONLY (≈0.03mm), never a visible reveal. Ports are machined INTO the body.
	 */
	portRecessLift: 0.002,
} as const;

/** Matte opening of a machined port recess — near-black, light-absorbing. */
export const PORT_RECESS_COLOR = '#0a0b0c';
/** The hold switch's slider, the one bright part seated inside its slot. */
export const PORT_SLIDER_COLOR = '#c9cdd1';

// ─── High-level geometry builders ────────────────────────────────────────────────────
// Pure functions that build the machined solids from dimensions. The Vue component
// consumes these — geometry logic stays testable and out of the render layer.

import type { Ipod3DDimensions } from './dimensions';

/**
 * Steel back shell: a thin rounded-rect slab, extruded with a generous bevel so
 * the back/sides pillow over and the front cap stays flat. A large bevel here
 * balloons the silhouette into a fat chrome band — the real chassis edge is a
 * fraction of the body depth.
 */
export function buildBodyGeometry(dims: Ipod3DDimensions): THREE.ExtrudeGeometry {
	const bevelT = Math.min(MECHANICAL.bodyFilletMax, dims.depth * MECHANICAL.bodyFilletDepthRatio);
	const bevelS = MECHANICAL.bodyFillet;
	const shape = new THREE.Shape();
	drawRoundedRect(shape, 0, 0, dims.width, dims.height, dims.radius);
	const geo = new THREE.ExtrudeGeometry(shape, {
		depth: dims.depth - bevelT * 2,
		bevelEnabled: true,
		bevelThickness: bevelT,
		bevelSize: bevelS,
		// Smoother edge roll-over and rounder in-plane corners so the silhouette reads
		// as a continuous radius, not a faceted polygon.
		bevelSegments: 10,
		curveSegments: 64,
	});
	geo.translate(0, 0, -(dims.depth / 2 - bevelT));
	geo.computeVertexNormals();
	return geo;
}

/**
 * Aluminum front face: a flat machined panel inset by the parting seam, with the
 * screen aperture and wheel bore cut clean through it. Hairline CHAMFER only — a
 * fat bevel rounds the apertures into soft lips.
 */
export function buildFaceGeometry(dims: Ipod3DDimensions): THREE.ExtrudeGeometry {
	const faceW = dims.width - dims.seam * 2;
	const faceH = dims.height - dims.seam * 2;
	const faceR = Math.max(dims.radius - dims.seam, 0.04);
	const shape = new THREE.Shape();
	drawRoundedRect(shape, 0, 0, faceW, faceH, faceR);

	// Cut the screen pocket with a clearance fit (aperture opened a hairline larger
	// than the LCD). The corner radius follows the aperture's true radius, grown by
	// half the clearance so the fillet stays concentric with the opening.
	const screenHole = new THREE.Path();
	drawRoundedRect(
		screenHole,
		0,
		dims.screenCenterY,
		dims.screenW + MECHANICAL.screenApertureClearance,
		dims.screenH + MECHANICAL.screenApertureClearance,
		dims.screenRadius + MECHANICAL.screenApertureClearance / 2,
	);
	shape.holes.push(screenHole);

	// Cut the wheel bore concentric to DATUM B, with its own clearance fit.
	const wheelHole = new THREE.Path();
	wheelHole.absarc(
		0,
		dims.wheelCenterY,
		dims.wheelOuterR + MECHANICAL.wheelBoreClearance,
		0,
		Math.PI * 2,
		false,
	);
	shape.holes.push(wheelHole);

	const geo = new THREE.ExtrudeGeometry(shape, {
		depth: MECHANICAL.facePlateDepth,
		bevelEnabled: true,
		bevelThickness: MECHANICAL.faceChamfer.thickness,
		bevelSize: MECHANICAL.faceChamfer.size,
		bevelSegments: 2,
		curveSegments: 48,
	});
	geo.computeVertexNormals();
	return geo;
}

/** One rounded plane shared by the LCD and the glass, cornered to the exact aperture radius. */
export function buildScreenPlaneGeometry(dims: Ipod3DDimensions): THREE.ShapeGeometry {
	return roundedPlaneGeometry(dims.screenW, dims.screenH, dims.screenRadius);
}

/** A stadium (capsule) outline — the machined slot profile of the hold switch and dock. */
export function makeStadiumShape(length: number, width: number): THREE.Shape {
	const s = new THREE.Shape();
	drawRoundedRect(s, 0, 0, length, width, width / 2);
	return s;
}

export interface ZLayers {
	front: number;
	frontFace: number;
	screenBezel: number;
	screenGlass: number;
	wheelRecess: number;
	wheelSurface: number;
	wheelCenter: number;
	wheelHtml: number;
	screenHtml: number;
	backPlate: number;
	backEngraving: number;
}

/**
 * Front-to-back ordering of the device surfaces as signed offsets from DATUM A
 * (the front face plane, z = +depth/2). Absolute world-unit offsets — not
 * depth-relative — so the stack stays crisp regardless of the preset-derived
 * body thickness.
 */
export function zLayers(depth: number): ZLayers {
	const f = depth / 2; // DATUM A — the front face plane
	return {
		front: f,
		frontFace: f + 0.012,
		screenBezel: f + 0.015,
		screenGlass: f + 0.05,
		wheelRecess: f - 0.008,
		wheelSurface: f + 0.002,
		wheelCenter: f + 0.008,
		wheelHtml: f + 0.014,
		screenHtml: f + 0.026,
		backPlate: -f - 0.001,
		backEngraving: -f - 0.003,
	};
}
