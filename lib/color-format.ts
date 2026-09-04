/**
 * Color format parsing — framework-free.
 *
 * Faithful port of the original's color-format.ts `parseColor`. Accepts hex
 * (#rgb / #rrggbb), rgb()/rgba(), hsl()/hsla() and normalizes any of them to an
 * uppercase #rrggbb. Returns null when the input is not a parseable color — the
 * caller treats that as "reject non-destructively" (revert the field, flash red).
 *
 * Kept separate from color.ts (which is three-adjacent color math) because the
 * UI fields are the only consumer and they need string→string normalization, not
 * perceptual distance.
 */

export function parseColor(value: string): string | null {
	const trimmed = value.trim().replace(/\s+/g, ' ');
	if (!trimmed) return null;

	// #rgb or #rrggbb
	const hexMatch = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(trimmed);
	if (hexMatch) {
		const h = hexMatch[1];
		if (h.length === 3) {
			const expanded = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
			return `#${expanded.toUpperCase()}`;
		}
		return `#${h.toUpperCase()}`;
	}

	// rgb() / rgba()
	const rgbMatch = /^rgba?\(\s*([^)]+)\)$/i.exec(trimmed);
	if (rgbMatch) {
		const parts = rgbMatch[1].split(',').map((p) => p.trim());
		if (parts.length >= 3) {
			const r = Number(parts[0]);
			const g = Number(parts[1]);
			const b = Number(parts[2]);
			if ([r, g, b].every((n) => Number.isFinite(n))) {
				return rgbToHex(r, g, b);
			}
		}
		return null;
	}

	// hsl() / hsla()
	const hslMatch = /^hsla?\(\s*([^)]+)\)$/i.exec(trimmed);
	if (hslMatch) {
		const parts = hslMatch[1].split(',').map((p) => p.trim());
		if (parts.length >= 3) {
			const h = Number(parts[0]);
			const s = parsePercent(parts[1]);
			const l = parsePercent(parts[2]);
			if ([h, s, l].every((n) => Number.isFinite(n))) {
				return hslToHex(h, s, l);
			}
		}
		return null;
	}

	return null;
}

function parsePercent(value: string): number {
	if (value.endsWith('%')) return Number(value.slice(0, -1));
	return Number(value);
}

function rgbToHex(r: number, g: number, b: number): string {
	const toHex = (x: number) =>
		Math.max(0, Math.min(255, Math.round(x)))
			.toString(16)
			.padStart(2, '0');
	return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function hslToHex(h: number, s: number, l: number): string {
	const sN = s / 100;
	const lN = l / 100;
	const c = (1 - Math.abs(2 * lN - 1)) * sN;
	const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
	const m = lN - c / 2;
	let r = 0;
	let g = 0;
	let b = 0;
	if (h < 60) [r, g, b] = [c, x, 0];
	else if (h < 120) [r, g, b] = [x, c, 0];
	else if (h < 180) [r, g, b] = [0, c, x];
	else if (h < 240) [r, g, b] = [0, x, c];
	else if (h < 300) [r, g, b] = [x, 0, c];
	else [r, g, b] = [c, 0, x];
	return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Normalize any parseable color to #rrggbb, or pass through when not parseable. */
export function normalizeHex(value: string): string {
	const parsed = parseColor(value);
	return parsed ? parsed : value.trim().toLowerCase();
}
