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
import * as THREE from 'three';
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
import type { CameraFocus } from '~/composables/useStudioCamera';
import {
	CAMERA_MOVES,
	HERO_POSE,
	cyclesForDuration,
	type CameraMove,
	type LoopStyle,
} from '~/lib/camera';
import type {
	IpodHardwarePresetId,
	IpodPresentationState,
	SongMetadata,
} from '~/lib/types';
import { INITIAL_SONG_METADATA } from '~/lib/types';

/** Export dock spec — aspect ratio of the capture frame. */
export type ExportAspect = 'story' | 'square' | 'portrait';
/** Export dock spec — render quality tier (drives sample count / resolution). */
export type ExportQuality = 'standard' | 'pro' | 'cinema';
/** What the capture pipeline is currently doing (idle, or a job descriptor). */
export type ExportState = 'idle' | 'png' | 'clip' | 'glb';

/** One entry in the Recent Exports history list. Session-transient (recomputed per load). */
export interface ExportRecord {
	id: string;
	title: string;
	move: string;
	aspect: ExportAspect;
	duration: number;
	createdAt: number;
}

/** On-device interaction model (drives the OS screen — wired in a later task). */
export type IpodInteractionModel = 'direct' | 'ipod-os' | 'ipod-os-original';
export type BatteryMode = 'manual' | 'solar';

const THREE_clamp = (v: number, min: number, max: number) =>
	Math.min(max, Math.max(min, v));

/** Live camera pose readout + goal, in designer-facing units (degrees + world units). */
export interface CameraPose {
	azimuth: number;
	elevation: number;
	reach: number;
}

// ─── Persistence keys ────────────────────────────────────────────────────────────────
const K_PRESENTATION = 'tresjs-ipod.presentation';
const K_STUDIO = 'tresjs-ipod.studio';
const K_METADATA = 'tresjs-ipod.metadata';
const K_PLAYBACK = 'tresjs-ipod.playback';
const K_INTERACTION = 'tresjs-ipod.interaction';
const K_CAMERA = 'tresjs-ipod.camera';
const K_EXPORT = 'tresjs-ipod.export';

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
		interaction: loadJSON<{
			model: IpodInteractionModel;
			batteryLevel: number;
			batteryMode: BatteryMode;
		}>(K_INTERACTION, {
			model: 'direct',
			batteryLevel: 0.8,
			batteryMode: 'manual',
		}),
		// Goal/pose are session-transient (never persisted) — always start at the
		// product framing. Discrete fields (focus/locked/origin) are merged in by
		// hydrateCamera() from localStorage.
		camera: {
			focus: 'product' as CameraFocus,
			locked: false,
			showOrigin: false,
			pose: { azimuth: 24, elevation: 10, reach: 14 },
			goal: { azimuth: 24, elevation: 10, reach: 14 },
		},
		// Export dock settings (persisted). Preview transport + job state are
		// session-transient and live in `exportRuntime` below.
		export: loadJSON<{
			aspect: ExportAspect;
			quality: ExportQuality;
			durationSec: number;
			speed: number;
			loopStyle: LoopStyle;
			previewMove: CameraMove;
		}>(K_EXPORT, {
			aspect: 'square',
			quality: 'standard',
			durationSec: 8,
			speed: 1,
			loopStyle: 'loop',
			previewMove: 'orbit',
		}),
		// Session-transient runtime (never persisted): live playhead, current job, notice.
		exportRuntime: {
			playing: false,
			t: 0,
			state: 'idle' as ExportState,
			history: [] as ExportRecord[],
			notice: null as string | null,
		},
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

		// ── Interaction / on-device state ─────────────────────────────────────────────
		setInteractionModel(model: IpodInteractionModel) {
			this.interaction.model = model;
			this.persistInteraction();
		},

		setBatteryLevel(level: number) {
			this.interaction.batteryLevel = Math.min(1, Math.max(0, level));
			this.persistInteraction();
		},

		setBatteryMode(mode: BatteryMode) {
			this.interaction.batteryMode = mode;
			this.persistInteraction();
		},

		// ── Camera ────────────────────────────────────────────────────────────────────
		/** Merge persisted discrete camera fields (focus/locked/origin) over the transient defaults. */
		hydrateCamera() {
			const saved = loadJSON<{
				focus?: CameraFocus;
				locked?: boolean;
				showOrigin?: boolean;
			}>(K_CAMERA, {});
			if (saved.focus) this.camera.focus = saved.focus;
			if (typeof saved.locked === 'boolean') this.camera.locked = saved.locked;
			if (typeof saved.showOrigin === 'boolean') this.camera.showOrigin = saved.showOrigin;
		},

		setCameraFocus(focus: CameraFocus) {
			this.camera.focus = focus;
			this.persistCamera();
		},

		setCameraLocked(locked: boolean) {
			this.camera.locked = locked;
			this.persistCamera();
		},

		toggleCameraLocked() {
			this.camera.locked = !this.camera.locked;
			this.persistCamera();
		},

		toggleShowOrigin() {
			this.camera.showOrigin = !this.camera.showOrigin;
			this.persistCamera();
		},

		/** Nudge a camera axis (steppers). Delta in degrees for az/el, world units for reach. */
		nudgeCamera(axis: keyof CameraPose, delta: number) {
			this.camera.goal[axis] = this.camera.goal[axis] + delta;
			this.camera.goal.reach = THREE_clamp(this.camera.goal.reach, 5.5, 22);
		},

		/**
		 * Set the camera goal (drag/steppers/focus all write here). Session-transient:
		 * the goal is live state that changes every frame, so it is NEVER persisted —
		 * only focus/locked/origin survive a reload.
		 */
		setCameraGoal(pose: Partial<CameraPose>) {
			this.camera.goal = { ...this.camera.goal, ...pose };
		},

		// ── Export dock ───────────────────────────────────────────────────────────────
		setAspect(aspect: ExportAspect) {
			this.export.aspect = aspect;
			this.persistExport();
		},

		setQuality(quality: ExportQuality) {
			this.export.quality = quality;
			this.persistExport();
		},

		setDurationSec(durationSec: number) {
			this.export.durationSec = Math.min(180, Math.max(2, durationSec));
			this.persistExport();
		},

		setSpeed(speed: number) {
			this.export.speed = speed;
			this.persistExport();
		},

		setLoopStyle(loopStyle: LoopStyle) {
			this.export.loopStyle = loopStyle;
			this.persistExport();
		},

		setPreviewMove(previewMove: CameraMove) {
			this.export.previewMove = previewMove;
			this.persistExport();
		},

		// ── Export runtime (session-transient) ─────────────────────────────────────────
		togglePreviewPlaying() {
			this.exportRuntime.playing = !this.exportRuntime.playing;
		},

		setPreviewT(t: number) {
			this.exportRuntime.t = Math.min(1, Math.max(0, t));
		},

		resetPlayhead() {
			this.exportRuntime.t = 0;
		},

		/**
		 * Begin a capture job — drives the real capture pipeline (lib/capture.ts).
		 *
		 * Flips job state (the veil mounts on `state !== 'idle'`), runs the matching
		 * capture, downloads the asset, surfaces a notice, then returns to idle so the
		 * UI stays interactive. Every path restores idle in `finally` so the veil can
		 * never wedge. Clip recording is gated on WebCodecs support.
		 */
		async beginExport(state: ExportState) {
			this.exportRuntime.state = state;
			this.exportRuntime.notice =
				state === 'clip'
					? 'Rendering clip…'
					: state === 'glb'
						? 'Exporting 3D model…'
						: 'Capturing still…';
			try {
				if (state === 'glb') {
					const { exportGlb, downloadBlob } = await import('~/lib/capture');
					const result = await exportGlb();
					if (!result) {
						this.exportRuntime.notice = 'Model not ready';
						return;
					}
					downloadBlob(
						new Blob([result.buffer], { type: 'model/gltf-binary' }),
						`ipod-3d-${Date.now()}.glb`,
					);
					this.showNotice(`Saved 3D Model · ${result.stats.meshes} parts`);
					return;
				}

				if (state === 'clip') {
					const { isClipRecordingSupported, recordIpodClip, buildClipDirector, downloadBlob } =
						await import('~/lib/capture');
					const { getCaptureTargets } = await import('~/lib/capture-bus');
					const move = CAMERA_MOVES.find((m) => m.id === this.export.previewMove) ?? CAMERA_MOVES[0];
					if (!isClipRecordingSupported()) {
						this.exportRuntime.notice = 'Clips need Chrome/Edge';
						return;
					}
					const t = getCaptureTargets();
					if (!t) {
						this.exportRuntime.notice = 'Canvas not ready';
						return;
					}
					const cam = t.camera instanceof THREE.PerspectiveCamera ? t.camera : null;
					if (!cam) {
						this.exportRuntime.notice = 'Canvas not ready';
						return;
					}
					const prevAspect = cam.aspect;
					const width = 1080;
					const height = this.export.aspect === 'portrait' ? 1350 : this.export.aspect === 'square' ? 1080 : 1920;
					const cycles = cyclesForDuration(this.export.previewMove, this.export.durationSec, this.export.speed, this.export.loopStyle);
					const director = buildClipDirector(
						cam,
						this.export.previewMove,
						HERO_POSE,
						cycles,
						this.export.speed,
						this.export.loopStyle,
						width / height,
					);
					const blob = await recordIpodClip({
						width,
						height,
						durationMs: this.export.durationSec * 1000,
						fps: 30,
						renderFrame: (p) => director(p),
					});
					// Restore the live rig's projection before the next frame.
					cam.aspect = prevAspect;
					cam.updateProjectionMatrix();
					if (!blob) {
						this.exportRuntime.notice = 'Clip failed';
						return;
					}
					downloadBlob(blob, `ipod-${move.id}-${Date.now()}.mp4`);
					this.showNotice(`Saved clip · ${this.export.durationSec}s`);
					return;
				}

				// PNG still (hero/front)
				const { captureHighRes, downloadBlob } = await import('~/lib/capture');
				const blob = await captureHighRes({ maxEdge: 2048 });
				if (!blob) {
					this.exportRuntime.notice = 'Capture failed';
					return;
				}
				downloadBlob(blob, `ipod-${Date.now()}.png`);
				this.showNotice('Saved still');
			} catch (error) {
				console.error('[export] capture failed', error);
				this.exportRuntime.notice = error instanceof Error ? error.message : 'Capture failed';
			} finally {
				this.exportRuntime.state = 'idle';
			}
		},

		pushExportRecord(record: Omit<ExportRecord, 'id' | 'createdAt'>) {
			this.exportRuntime.history.unshift({
				...record,
				id: `${Date.now()}`,
				createdAt: Date.now(),
			});
			this.exportRuntime.history = this.exportRuntime.history.slice(0, 12);
		},

		showNotice(notice: string) {
			this.exportRuntime.notice = notice;
		},

		clearNotice() {
			this.exportRuntime.notice = null;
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
		persistInteraction() {
			saveJSON(K_INTERACTION, this.interaction);
		},
		/** Persist only the discrete camera fields — goal/pose are session-transient. */
		persistCamera() {
			saveJSON(K_CAMERA, {
				focus: this.camera.focus,
				locked: this.camera.locked,
				showOrigin: this.camera.showOrigin,
			});
		},
		persistExport() {
			saveJSON(K_EXPORT, this.export);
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
			this.interaction = {
				model: 'direct',
				batteryLevel: 0.8,
				batteryMode: 'manual',
			};
			this.camera = {
				focus: 'product',
				locked: false,
				showOrigin: false,
				pose: { azimuth: 24, elevation: 10, reach: 14 },
				goal: { azimuth: 24, elevation: 10, reach: 14 },
			};
			this.persistPresentation();
			this.persistStudio();
			this.persistMetadata();
			this.persistPlayback();
			this.persistInteraction();
			this.persistCamera();
		},
	},
});
