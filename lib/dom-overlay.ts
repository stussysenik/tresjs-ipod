/**
 * DOM overlay projection — the manual replacement for drei <Html transform>.
 *
 * TresJS ships no <Html> equivalent, yet the original floats the now-playing
 * screen and the click-wheel glyphs as DOM portals that track their 3D planes.
 * drei's <Html transform> does one thing: each frame it projects the 4
 * world-space corners of the plane to screen pixels, then applies the unique
 * CSS matrix3d that warps the DOM rectangle onto that projected quad — a
 * perspective-correct textured-quad homography. That is what makes the DOM
 * content read as *painted onto* the 3D plane at any camera angle instead of
 * billboarded facing the lens.
 *
 * This module is the framework-free math for that warp. The Vue composable
 * (useDomOverlay) runs it every frame; the overlay components consume the
 * result. Kept pure so the projection is unit-testable without a renderer.
 */
import * as THREE from 'three';

export interface ScreenPoint {
	x: number;
	y: number;
}

/** Plane definition in world space: centre, the two in-plane axes, half-size. */
export interface OverlayPlane {
	center: THREE.Vector3;
	right: THREE.Vector3; // unit axis along the plane's local +x
	up: THREE.Vector3; // unit axis along the plane's local +y
	halfWidth: number; // world units
	halfHeight: number; // world units
}

/** The 4 corners of a plane in world space — TL, TR, BR, BL (screen order). */
export function planeCorners(p: OverlayPlane): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] {
	const { center, right, up, halfWidth, halfHeight } = p;
	const tl = center.clone().addScaledVector(right, -halfWidth).addScaledVector(up, halfHeight);
	const tr = center.clone().addScaledVector(right, halfWidth).addScaledVector(up, halfHeight);
	const br = center.clone().addScaledVector(right, halfWidth).addScaledVector(up, -halfHeight);
	const bl = center.clone().addScaledVector(right, -halfWidth).addScaledVector(up, -halfHeight);
	return [tl, tr, br, bl];
}

/** Project a world point to CSS pixels (origin top-left). */
export function projectWorldToScreen(
	world: THREE.Vector3,
	camera: THREE.Camera,
	width: number,
	height: number,
): ScreenPoint {
	const v = world.clone().project(camera);
	return {
		x: (v.x * 0.5 + 0.5) * width,
		y: (-v.y * 0.5 + 0.5) * height,
	};
}

/** Signed area of a quad — near-zero means degenerate (edge-on / behind). */
export function quadArea(pts: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint]): number {
	const a =
		pts[0].x * (pts[1].y - pts[3].y) +
		pts[1].x * (pts[3].y - pts[0].y) +
		pts[3].x * (pts[0].y - pts[1].y);
	const b =
		pts[1].x * (pts[2].y - pts[0].y) +
		pts[2].x * (pts[0].y - pts[1].y) +
		pts[0].x * (pts[1].y - pts[2].y);
	return (a + b) * 0.5;
}

/** Solve an 8x8 linear system (Gauss + partial pivot). Returns null if singular. */
function solve8(A: number[][], b: number[]): number[] | null {
	const n = 8;
	const M = A.map((row, i) => [...row, b[i]]);
	for (let col = 0; col < n; col++) {
		let maxRow = col;
		for (let r = col + 1; r < n; r++) {
			if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
		}
		if (Math.abs(M[maxRow][col]) < 1e-10) return null;
		[M[col], M[maxRow]] = [M[maxRow], M[col]];
		for (let r = col + 1; r < n; r++) {
			const f = M[r][col] / M[col][col];
			for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
		}
	}
	const x = new Array(n).fill(0);
	for (let r = n - 1; r >= 0; r--) {
		let s = M[r][n];
		for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
		x[r] = s / M[r][r];
	}
	return x;
}

/**
 * The CSS matrix3d that maps a rectangle (0,0)-(w,h) onto the quadrilateral
 * formed by 4 destination points [TL,TR,BR,BL]. This is the 2D homography
 * (projective transform) — the exact operation drei's <Html transform> performs
 * to make DOM content drape a 3D plane.
 *
 * Returns null when the quad is degenerate (plane edge-on or behind camera),
 * signalling the caller to hide the overlay.
 */
export function quadToMatrix3D(
	dst: [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint],
	w: number,
	h: number,
): string | null {
	// Source corners of the DOM rectangle.
	const src: Array<[number, number]> = [
		[0, 0],
		[w, 0],
		[w, h],
		[0, h],
	];
	// Solve for homography params m0..m7 (m8 normalized to 1):
	//   X = (m0*x + m1*y + m2) / (m6*x + m7*y + 1)
	//   Y = (m3*x + m4*y + m5) / (m6*x + m7*y + 1)
	const A: number[][] = [];
	const b: number[] = [];
	for (let i = 0; i < 4; i++) {
		const [x, y] = src[i];
		const X = dst[i].x;
		const Y = dst[i].y;
		A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
		b.push(X);
		A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
		b.push(Y);
	}
	const m = solve8(A, b);
	if (!m) return null;
	// CSS matrix3d is column-major: m11,m21,m31,m41, m12,m22,m32,m42, ...
	return `matrix3d(${m[0]}, ${m[3]}, 0, ${m[6]}, ${m[1]}, ${m[4]}, 0, ${m[7]}, 0, 0, 1, 0, ${m[2]}, ${m[5]}, 0, 1)`;
}

export interface ComputedOverlay {
	transform: string;
	visible: boolean;
}

/** A plane's outward unit normal, from its right × up axes. */
export function planeNormal(p: OverlayPlane): THREE.Vector3 {
	return p.right.clone().cross(p.up).normalize();
}

/**
 * Project a world plane to screen and produce the warp transform for a DOM
 * element of (pixelWidth x pixelHeight). Pure function of its inputs.
 *
 * Hides the overlay when the plane faces away from the camera (e.g. orbiting to
 * the back of the device) or the projected quad is degenerate (edge-on).
 */
export function computeOverlay(
	plane: OverlayPlane,
	camera: THREE.Camera,
	cssWidth: number,
	cssHeight: number,
	pixelWidth: number,
	pixelHeight: number,
): ComputedOverlay {
	// Front/back: the plane is visible only when the camera sits on the side its
	// normal points toward. The screen/wheel live on the front face (+z), so this
	// naturally hides them from a back view without any raycast occlusion.
	const normal = planeNormal(plane);
	const toCamera = camera.position.clone().sub(plane.center);
	if (normal.dot(toCamera) <= 0) {
		return { transform: 'none', visible: false };
	}

	const corners = planeCorners(plane);
	const proj = corners.map((c) => projectWorldToScreen(c, camera, cssWidth, cssHeight)) as [
		ScreenPoint,
		ScreenPoint,
		ScreenPoint,
		ScreenPoint,
	];
	const area = quadArea(proj);
	if (Math.abs(area) < 50) {
		return { transform: 'none', visible: false };
	}
	const transform = quadToMatrix3D(proj, pixelWidth, pixelHeight);
	if (!transform) return { transform: 'none', visible: false };
	return { transform, visible: true };
}
