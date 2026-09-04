/**
 * iPod workbench store — the single source of truth for the 3D studio.
 *
 * Replaces the original's XState central machine with idiomatic Pinia. Holds
 * the workbench model (presentation finish, studio direction, song metadata,
 * playback) and persists every slice to localStorage so a refresh lands back
 * in the same composition.
 *
 * Framework note: this store is deliberately thin. All the interesting logic
 * (color derivation, rig reshaping, geometry projection) lives in lib/ — pure,
 * testable, framework-free. The store just dispatches intents and holds state.
 */

import { defineStore } from 'pinia';
import {
	cloneLightingConfig,
	DESIGNER_DARK_RIG,
	RIG_PRESETS,
	type RigPreset,
	type StudioLightingConfig,
} from '~/lib/lighting';
import { deriveWheelColors } from '~/lib/color';
import {
	DEFAULT_HARDWARE_PRESET_ID,
	getIpodClassicPreset,
	type IpodClassicPresetDefinition,
} from '~/lib/presets';
import type {
	IpodHardwarePresetId,
	IpodPresentationState,
	SongMetadata,
} from '~/lib/types';
import { INITIAL_SONG_METADATA } from '~/lib/types';

// ─── Persistence keys ────────────────────────────────────────────────────────────────
const K_PRESENTATION = 'tresjs-ipod.presentation';
const K_STUDIO = 'tresjs-ipod.studio';
const K_METADATA = 'tresjs-ipod.metadata';
const K_PLAYBACK = 'tresjs-ipod.playback';

function loadJSON<T>(key: string, fallback: T): T {
	if (import.meta.server) return fallback;
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}

function saveJSON(key: string, value: unknown) {
	if (import.meta.server) return;
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// storage full or unavailable — non-fatal, session still works
	}
}

function createInitialPresentation(): IpodPresentationState {
	const preset = getIpodClassicPreset(DEFAULT_HARDWARE_PRESET_ID);
	const wheel = deriveWheelColors(preset.defaultShellColor);
	return {
		skinColor: preset.defaultShellColor,
		bgColor: preset.defaultBackdropColor,
		ringColor: preset.defaultRingColor ?? wheel.gradient.via,
		centerColor: preset.defaultCenterColor ?? wheel.centerGradient.via,
		backColor: '#cfd3d7',
		edgeColor: '#cfd3d7',
		bezelColor: '#0a0a0a',
		hardwarePreset: DEFAULT_HARDWARE_PRESET_ID,
	};
}

export interface PlaybackState {
	currentTime: number;
	duration: number;
	isPlaying: boolean;
}

export const useIpodStore = defineStore('ipod', {
	state: () => ({
		presentation: loadJSON<IpodPresentationState>(
			K_PRESENTATION,
			createInitialPresentation(),
		),
		studio: loadJSON<{
			lighting: StudioLightingConfig;
			technicalFlat: boolean;
			showPorts: boolean;
			marquee: boolean;
		}>(K_STUDIO, {
			lighting: cloneLightingConfig(DESIGNER_DARK_RIG),
			technicalFlat: false,
			showPorts: false,
			marquee: true,
		}),
		metadata: loadJSON<SongMetadata>(K_METADATA, INITIAL_SONG_METADATA),
		playback: loadJSON<PlaybackState>(K_PLAYBACK, {
			currentTime: INITIAL_SONG_METADATA.currentTime,
			duration: INITIAL_SONG_METADATA.duration,
			isPlaying: false,
		}),
	}),

	getters: {
		/** The resolved hardware preset definition. */
		preset: (state): IpodClassicPresetDefinition =>
			getIpodClassicPreset(state.presentation.hardwarePreset),

		/** Wheel colors derived from the current case color (or preset override). */
		wheelColors: (state) => {
			const preset = getIpodClassicPreset(state.presentation.hardwarePreset);
			return deriveWheelColors(preset.defaultShellColor);
		},

		/** The active lighting rig preset id (or 'custom' if edited off-preset). */
		activeRigId(): string {
			const current = this.studio.lighting;
			const match = RIG_PRESETS.find(
				(p) => p.config.name === current.name,
			);
			return match?.id ?? 'custom';
		},
	},

	actions: {
		// ── Presentation: finish colors ─────────────────────────────────────────────
		setSkinColor(color: string) {
			this.presentation.skinColor = color;
			this.persistPresentation();
		},
		setBgColor(color: string) {
			this.presentation.bgColor = color;
			this.persistPresentation();
		},
		setRingColor(color: string) {
			this.presentation.ringColor = color;
			this.persistPresentation();
		},
		setCenterColor(color: string) {
			this.presentation.centerColor = color;
			this.persistPresentation();
		},
		setBackColor(color: string) {
			this.presentation.backColor = color;
			this.persistPresentation();
		},
		setEdgeColor(color: string) {
			this.presentation.edgeColor = color;
			this.persistPresentation();
		},
		setBezelColor(color: string) {
			this.presentation.bezelColor = color;
			this.persistPresentation();
		},

		setHardwarePreset(presetId: IpodHardwarePresetId) {
			const preset = getIpodClassicPreset(presetId);
			this.presentation.hardwarePreset = presetId;
			// First-load semantics: adopt the preset's curated finish so the
			// device matches what clicking the matching finish produces.
			this.presentation.skinColor = preset.defaultShellColor;
			this.presentation.bgColor = preset.defaultBackdropColor;
			const wheel = deriveWheelColors(preset.defaultShellColor);
			this.presentation.ringColor =
				preset.defaultRingColor ?? wheel.gradient.via;
			this.presentation.centerColor =
				preset.defaultCenterColor ?? wheel.centerGradient.via;
			this.persistPresentation();
		},

		// ── Studio: lighting ─────────────────────────────────────────────────────────
		setRigPreset(presetId: string) {
			const preset = RIG_PRESETS.find((p) => p.id === presetId);
			if (!preset) return;
			this.studio.lighting = cloneLightingConfig(preset.config);
			if (preset.stage) this.presentation.bgColor = preset.stage;
			this.persistStudio();
			this.persistPresentation();
		},

		setLighting(lighting: StudioLightingConfig) {
			this.studio.lighting = lighting;
			this.persistStudio();
		},

		updateLightingSpot(
			role: 'key' | 'fill' | 'rim',
			patch: Partial<{ color: string; intensity: number }>,
		) {
			const spot = this.studio.lighting[role];
			if (patch.color !== undefined) spot.color = patch.color;
			if (patch.intensity !== undefined) spot.intensity = patch.intensity;
			this.persistStudio();
		},

		toggleTechnicalFlat() {
			this.studio.technicalFlat = !this.studio.technicalFlat;
			this.persistStudio();
		},

		togglePorts() {
			this.studio.showPorts = !this.studio.showPorts;
			this.persistStudio();
		},

		toggleMarquee() {
			this.studio.marquee = !this.studio.marquee;
			this.persistStudio();
		},

		// ── Metadata / playback ─────────────────────────────────────────────────────
		setMetadata(patch: Partial<SongMetadata>) {
			this.metadata = { ...this.metadata, ...patch };
			this.persistMetadata();
		},

		setPlayback(patch: Partial<PlaybackState>) {
			this.playback = { ...this.playback, ...patch };
			this.persistPlayback();
		},

		togglePlaying() {
			this.playback.isPlaying = !this.playback.isPlaying;
			this.persistPlayback();
		},

		// ── Persistence ─────────────────────────────────────────────────────────────
		persistPresentation() {
			saveJSON(K_PRESENTATION, this.presentation);
		},
		persistStudio() {
			saveJSON(K_STUDIO, this.studio);
		},
		persistMetadata() {
			saveJSON(K_METADATA, this.metadata);
		},
		persistPlayback() {
			saveJSON(K_PLAYBACK, this.playback);
		},

		/** Wipe all persisted state and reset to factory defaults. */
		resetAll() {
			this.presentation = createInitialPresentation();
			this.studio = {
				lighting: cloneLightingConfig(DESIGNER_DARK_RIG),
				technicalFlat: false,
				showPorts: false,
				marquee: true,
			};
			this.metadata = { ...INITIAL_SONG_METADATA };
			this.playback = {
				currentTime: INITIAL_SONG_METADATA.currentTime,
				duration: INITIAL_SONG_METADATA.duration,
				isPlaying: false,
			};
			this.persistPresentation();
			this.persistStudio();
			this.persistMetadata();
			this.persistPlayback();
		},
	},
});
