/**
 * Color math for the iPod studio — framework-free (no three, no Vue).
 *
 * Ported faithfully from the original's color-proximity.ts + color-manifest.ts.
 * Every function is a deterministic transform of its inputs, so the renderer,
 * the UI, and the export pipeline all agree on the same values.
 */

export type Hsl = { h: number; s: number; l: number };
export type Rgb = { r: number; g: number; b: number };

export function hexToRgb(hex: string): Rgb {
	const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
	if (!result) return { r: 0, g: 0, b: 0 };
	return {
		r: parseInt(result[1], 16),
		g: parseInt(result[2], 16),
		b: parseInt(result[3], 16),
	};
}

export function rgbToHex(r: number, g: number, b: number): string {
	const toHex = (x: number) =>
		Math.max(0, Math.min(255, Math.round(x)))
			.toString(16)
			.padStart(2, '0');
	return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function hexToHsl(hex: string): Hsl {
	const { r, g, b } = hexToRgb(hex);
	const nr = r / 255;
	const ng = g / 255;
	const nb = b / 255;
	const max = Math.max(nr, ng, nb);
	const min = Math.min(nr, ng, nb);
	const l = (max + min) / 2;
	let h = 0;
	let s = 0;
	if (max !== min) {
		const d = max - min;
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
		switch (max) {
			case nr:
				h = ((ng - nb) / d + (ng < nb ? 6 : 0)) / 6;
				break;
			case ng:
				h = ((nb - nr) / d + 2) / 6;
				break;
			case nb:
				h = ((nr - ng) / d + 4) / 6;
				break;
		}
	}
	return { h: Math.round(h * 360), s, l };
}

export function hslToHex(h: number, s: number, l: number): string {
	const hue = ((h % 360) + 360) % 360;
	const c = (1 - Math.abs(2 * l - 1)) * s;
	const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
	const m = l - c / 2;
	const hPrime = hue / 60;
	let r: number, g: number, b: number;
	if (hPrime < 1) [r, g, b] = [c, x, 0];
	else if (hPrime < 2) [r, g, b] = [x, c, 0];
	else if (hPrime < 3) [r, g, b] = [0, c, x];
	else if (hPrime < 4) [r, g, b] = [0, x, c];
	else if (hPrime < 5) [r, g, b] = [x, 0, c];
	else [r, g, b] = [c, 0, x];
	return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function rgbToXyz({ r, g, b }: Rgb): { x: number; y: number; z: number } {
	let nr = r / 255;
	let ng = g / 255;
	let nb = b / 255;
	nr = nr > 0.04045 ? ((nr + 0.055) / 1.055) ** 2.4 : nr / 12.92;
	ng = ng > 0.04045 ? ((ng + 0.055) / 1.055) ** 2.4 : ng / 12.92;
	nb = nb > 0.04045 ? ((nb + 0.055) / 1.055) ** 2.4 : nb / 12.92;
	return {
		x: (nr * 0.4124564 + ng * 0.3575761 + nb * 0.1804375) * 100,
		y: (nr * 0.2126729 + ng * 0.7151522 + nb * 0.072175) * 100,
		z: (nr * 0.0193339 + ng * 0.119192 + nb * 0.9503041) * 100,
	};
}

function xyzToLab(xyz: { x: number; y: number; z: number }): {
	l: number;
	a: number;
	b: number;
} {
	const refX = 95.047;
	const refY = 100;
	const refZ = 108.883;
	let x = xyz.x / refX;
	let y = xyz.y / refY;
	let z = xyz.z / refZ;
	x = x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116;
	y = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
	z = z > 0.008856 ? Math.cbrt(z) : 7.787 * z + 16 / 116;
	return {
		l: 116 * y - 16,
		a: 500 * (x - y),
		b: 200 * (y - z),
	};
}

export function rgbToLab(rgb: Rgb): { l: number; a: number; b: number } {
	return xyzToLab(rgbToXyz(rgb));
}

export function hexToLab(hex: string): { l: number; a: number; b: number } {
	return rgbToLab(hexToRgb(hex));
}

export function deltaECIE76(a: string, b: string): number {
	const labA = hexToLab(a);
	const labB = hexToLab(b);
	const dl = labA.l - labB.l;
	const da = labA.a - labB.a;
	const db = labA.b - labB.b;
	return Math.sqrt(dl * dl + da * da + db * db);
}

export function deltaECIEDE2000(a: string, b: string): number {
	const labA = hexToLab(a);
	const labB = hexToLab(b);
	const l1 = labA.l;
	const a1 = labA.a;
	const b1 = labA.b;
	const l2 = labB.l;
	const a2 = labB.a;
	const b2 = labB.b;

	const c1 = Math.sqrt(a1 * a1 + b1 * b1);
	const c2 = Math.sqrt(a2 * a2 + b2 * b2);
	const cBar = (c1 + c2) / 2;
	const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7)));
	const a1Prime = a1 * (1 + g);
	const a2Prime = a2 * (1 + g);
	const c1Prime = Math.sqrt(a1Prime * a1Prime + b1 * b1);
	const c2Prime = Math.sqrt(a2Prime * a2Prime + b2 * b2);
	const cBarPrime = (c1Prime + c2Prime) / 2;

	let h1Prime = (Math.atan2(b1, a1Prime) * 180) / Math.PI;
	if (h1Prime < 0) h1Prime += 360;
	let h2Prime = (Math.atan2(b2, a2Prime) * 180) / Math.PI;
	if (h2Prime < 0) h2Prime += 360;

	const deltaLPrime = l2 - l1;
	const deltaCPrime = c2Prime - c1Prime;

	let deltaHPrime: number;
	if (c1Prime * c2Prime === 0) {
		deltaHPrime = 0;
	} else {
		let dh = h2Prime - h1Prime;
		if (Math.abs(dh) > 180) dh = dh > 0 ? dh - 360 : dh + 360;
		deltaHPrime = 2 * Math.sqrt(c1Prime * c2Prime) * Math.sin((dh * Math.PI) / 180 / 2);
	}

	const lBarPrime = (l1 + l2) / 2;
	const hBarPrime =
		Math.abs(h1Prime - h2Prime) > 180
			? (h1Prime + h2Prime + 360) / 2
			: (h1Prime + h2Prime) / 2;

	const t =
		1 -
		0.17 * Math.cos(((hBarPrime - 30) * Math.PI) / 180) +
		0.24 * Math.cos((2 * hBarPrime * Math.PI) / 180) +
		0.32 * Math.cos(((3 * hBarPrime + 6) * Math.PI) / 180) -
		0.2 * Math.cos(((4 * hBarPrime - 63) * Math.PI) / 180);

	const sl = 1 + (0.015 * (lBarPrime - 50) ** 2) / Math.sqrt(20 + (lBarPrime - 50) ** 2);
	const sc = 1 + 0.045 * cBarPrime;
	const sh = 1 + 0.015 * cBarPrime * t;

	const rt =
		-2 *
		Math.sqrt(cBarPrime ** 7 / (cBarPrime ** 7 + 25 ** 7)) *
		Math.sin((60 * Math.exp(-(((hBarPrime - 275) / 25) ** 2)) * Math.PI) / 180);

	const kl = 1;
	const kc = 1;
	const kh = 1;

	return Math.sqrt(
		(deltaLPrime / (kl * sl)) ** 2 +
			(deltaCPrime / (kc * sc)) ** 2 +
			(deltaHPrime / (kh * sh)) ** 2 +
			rt * (deltaCPrime / (kc * sc)) * (deltaHPrime / (kh * sh)),
	);
}

export function colorDistance(a: string, b: string): number {
	return deltaECIEDE2000(a, b);
}

/**
 * Derive the screen gasket color from the case skin color.
 * The gasket reads as a slightly recessed shadowed edge between shell and display.
 */
export function deriveGasketColor(skinHex: string): string {
	const { h, s, l } = hexToHsl(skinHex);
	if (l < 0.18) return '#110f0f';
	if (l > 0.7) return hslToHex(h, s, l);
	const ratio = 0.55 + (l - 0.18) * 0.63;
	const gasketL = Math.max(0.06, l * ratio);
	return hslToHex(h, s * 0.5, gasketL);
}

// ─── Wheel color derivation ─────────────────────────────────────────────────────────

export type WheelColorway = 'dark' | 'mid' | 'light';

export interface WheelColors {
	gradient: { from: string; via: string; to: string };
	border: string;
	label: string;
	centerGradient: { from: string; via: string; to: string };
}

/**
 * Perceived luminance (Rec.709, gamma-encoded) — 0 (black) .. 1 (white).
 * Separation is a question of *perceived* brightness, which is what the
 * gamma curve models.
 */
export function relativeLuminance(hex: string): number {
	const { r, g, b } = hexToRgb(hex);
	const nr = r / 255;
	const ng = g / 255;
	const nb = b / 255;
	return 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
	if (edge0 === edge1) return x < edge0 ? 0 : 1;
	const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
	return t * t * (3 - 2 * t);
}

export function wheelColorwayForLuminance(lum: number): WheelColorway {
	if (lum < 0.35) return 'dark';
	if (lum < 0.7) return 'mid';
	return 'light';
}

/**
 * Derive the click-wheel's full colorway from the case color.
 * Dark cases get light wheels (contrast); light cases get dark wheels.
 */
export function deriveWheelColors(caseHex: string): WheelColors {
	const lum = relativeLuminance(caseHex);
	const way = wheelColorwayForLuminance(lum);
	const { h, s, l } = hexToHsl(caseHex);

	if (way === 'dark') {
		return {
			gradient: { from: '#3a3d42', via: '#2a2c30', to: '#1d1f22' },
			border: '#151618',
			label: '#e8eaed',
			centerGradient: { from: '#5a5e64', via: '#4a4d52', to: '#3a3d42' },
		};
	}
	if (way === 'mid') {
		const midL = Math.max(0.15, Math.min(0.85, l + 0.15));
		return {
			gradient: {
				from: hslToHex(h, s * 0.3, midL),
				via: hslToHex(h, s * 0.25, midL - 0.06),
				to: hslToHex(h, s * 0.2, midL - 0.12),
			},
			border: hslToHex(h, s * 0.2, midL - 0.2),
			label: lum > 0.5 ? '#1a1a1a' : '#e8eaed',
			centerGradient: {
				from: hslToHex(h, s * 0.35, midL + 0.08),
				via: hslToHex(h, s * 0.3, midL),
				to: hslToHex(h, s * 0.25, midL - 0.06),
			},
		};
	}
	return {
		gradient: { from: '#e8eaed', via: '#d4d7db', to: '#c0c3c8' },
		border: '#abaeb3',
		label: '#1a1a1a',
		centerGradient: { from: '#f5f6f7', via: '#e8eaed', to: '#dadde0' },
	};
}

export const DEFAULT_SHELL_COLOR = '#F2F2F2';
export const DEFAULT_BACKDROP_COLOR = '#FFFFFF';

// ─── Color-manifest constants ──────────────────────────────────────────────────
// Ported from the original's color-manifest.ts — the canonical 6G finishes and
// the curated one-tap favorites that ship with the app.

/** Authentic iPod 6G Black case — warm undertone. */
export const IPOD_6G_BLACK = '#1b1818';
/** Authentic iPod 6G Silver case — cool neutral anodized aluminum. */
export const IPOD_6G_SILVER = '#C8C9CB';

export const DEFAULT_BACK_COLOR = '#cfd3d7';
export const DEFAULT_BEZEL_COLOR = '#0a0a0a';

export interface ManifestFavorite {
	label: string;
	value: string;
}

/** Curated one-tap case colors (the "Quick" strip in the color cockpit). */
export const CASE_CURATED_FAVORITES: readonly ManifestFavorite[] = [
	{ label: 'Bright White', value: '#FBFBF8' },
	{ label: 'Pearl Gray', value: '#E4E4E6' },
	{ label: 'Silver', value: '#D9DADC' },
	{ label: 'Brushed Steel', value: '#C7C9CD' },
	{ label: 'Gunmetal', value: '#535861' },
	{ label: 'Black', value: '#1B1B1F' },
] as const;

/** Derive the matte screen surround (the black mask around the lit LCD). */
export function deriveScreenSurround(skinHex: string): string {
	const lum = relativeLuminance(skinHex);
	return lum > 0.5 ? '#050505' : '#0a0a0c';
}
