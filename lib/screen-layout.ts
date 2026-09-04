/**
 * Derives the now-playing screen + click-wheel UI tokens for the 3D overlay.
 *
 * The original hand-tunes these per preset (status bar height, font sizes, artwork
 * column, label seat…). The port's presets deliberately omit pure-2D UI tokens —
 * the in-scene screen and wheel geometry is projected from dimensions, not
 * transcribed. So here we DERIVE them: every token scales as a fixed ratio of the
 * projected pixel plane (screenHtmlPx / wheelHtmlPx), using the canonical 580-geometry
 * classic-2008-black as the ratio baseline. The result is visually faithful to the
 * hand-tuned original at any preset scale, with zero per-preset UI data.
 *
 * Ratios are locked to the original's classic-2008-black screen/wheel tokens:
 *   frameWidth 291.4, frameHeight 221.4, wheel Ø212.9, button Ø76.2.
 */

// ── Baseline (580-geometry) plane sizes the ratios are authored against ──────────
const BASE_SCREEN_W = 291.4;
const BASE_SCREEN_H = 221.4;
const BASE_WHEEL = 212.9;

export interface ScreenLayout {
	// status bar
	statusBarHeight: number;
	statusBarPaddingX: number;
	// content grid
	contentPaddingX: number;
	contentPaddingTop: number;
	contentGapX: number;
	artworkSize: number;
	artworkColumnWidth: number;
	// progress footer
	progressHeight: number;
	progressBottom: number;
	progressPaddingTop: number;
	// type
	titleFontSize: number;
	artistFontSize: number;
	albumFontSize: number;
	metaFontSize: number;
	titleMarginBottom: number;
	artistMarginBottom: number;
	albumMarginBottom: number;
	metaMarginBottom: number;
}

export function deriveScreenLayout(screenHtmlPx: { width: number; height: number }): ScreenLayout {
	const sx = screenHtmlPx.width / BASE_SCREEN_W;
	const sy = screenHtmlPx.height / BASE_SCREEN_H;
	// Horizontal metrics scale with width, vertical with height — keeps the layout
	// correct even if the aspect ever diverges from the baseline.
	return {
		statusBarHeight: 18 * sy,
		statusBarPaddingX: 8 * sx,
		contentPaddingX: 12 * sx,
		contentPaddingTop: 10 * sy,
		contentGapX: 12 * sx,
		artworkSize: 132 * sx,
		artworkColumnWidth: 144 * sx,
		progressHeight: 34 * sy,
		progressBottom: 4 * sy,
		progressPaddingTop: 4 * sy,
		titleFontSize: 14.5 * sx,
		artistFontSize: 11.2 * sx,
		albumFontSize: 11.2 * sx,
		metaFontSize: 10.5 * sx,
		titleMarginBottom: 4 * sy,
		artistMarginBottom: 4 * sy,
		albumMarginBottom: 10 * sy,
		metaMarginBottom: 6 * sy,
	};
}

export interface WheelLayout {
	labelFontSize: number;
	labelTracking: string;
	sideIconSize: number;
	playPauseIconSize: number;
	/** Distance from wheel rim to a label's optical centre (px on the DOM plane). */
	labelSeat: number;
}

export function deriveWheelLayout(wheelHtmlPx: { width: number; height: number }): WheelLayout {
	const s = wheelHtmlPx.width / BASE_WHEEL;
	// labelSeat mirrors the original's wheelLabelSeatPx: the band midline.
	const labelSeat = ((wheelHtmlPx.width - wheelHtmlPx.width * (76.2 / 212.9)) / 2) * 0.5;
	return {
		labelFontSize: 11.5 * s,
		labelTracking: '0.08em',
		sideIconSize: 20 * s,
		playPauseIconSize: 15 * s,
		labelSeat,
	};
}
