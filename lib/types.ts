/**
 * Core domain types for the iPod 3D studio.
 *
 * Framework-free: no Vue, no three. These are the plain-data shapes the Pinia
 * store, the renderer, and the export pipeline all read from — one source of truth.
 */

export type IpodViewMode = 'flat' | '3d' | 'focus' | 'preview' | 'ascii';

export type IpodHardwarePresetId =
	| 'classic-2007'
	| 'classic-2008'
	| 'classic-2009'
	| 'classic-2008-black'
	| 'classic-2008-silver';

export interface SongMetadata {
	title: string;
	artist: string;
	album: string;
	artwork: string;
	duration: number;
	currentTime: number;
	rating: number;
	trackNumber: number;
	totalTracks: number;
}

export const INITIAL_SONG_METADATA: SongMetadata = {
	title: 'Chamakay',
	artist: 'Blood Orange',
	album: 'Cupid Deluxe',
	artwork: '/default-artwork.png',
	duration: 252,
	currentTime: 47,
	rating: 4,
	trackNumber: 2,
	totalTracks: 12,
};

/** The five user-tunable exterior colours of the device, plus the stage behind it. */
export interface IpodPresentationState {
	/** Anodized aluminium front face / body. */
	skinColor: string;
	/** Stage / backdrop colour the device sits against. */
	bgColor: string;
	/** Click-wheel outer ring. */
	ringColor: string;
	/** Click-wheel centre button. */
	centerColor: string;
	/** Mirror-polished stainless back shell. */
	backColor: string;
	/** Side/rim band around the device edge. */
	edgeColor: string;
	/** Matte mask framing the LCD aperture. */
	bezelColor: string;
	hardwarePreset: IpodHardwarePresetId;
}

import { DEFAULT_BACK_COLOR, DEFAULT_BEZEL_COLOR } from './color';
export { DEFAULT_BACK_COLOR, DEFAULT_BEZEL_COLOR };

export function createInitialPresentation(): IpodPresentationState {
	return {
		skinColor: '#F2F2F2',
		bgColor: '#FFFFFF',
		ringColor: '#8a8d91',
		centerColor: '#c9cdd1',
		backColor: DEFAULT_BACK_COLOR,
		edgeColor: DEFAULT_BACK_COLOR,
		bezelColor: DEFAULT_BEZEL_COLOR,
		hardwarePreset: 'classic-2008-black',
	};
}
