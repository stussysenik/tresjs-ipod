/**
 * Studio lighting — the data model of the 3D studio rig.
 *
 * Ported faithfully from the original's studio-lighting-config.ts (already
 * framework-free: no React, no three, no drei). Holds the pure description of a
 * lighting setup so it can be (a) embedded in the persisted workbench model,
 * (b) live-tuned by the Lighting Cockpit, and (c) rendered by <StudioLighting> —
 * all three reading the exact same record. One source of truth, deterministic
 * by hex value.
 *
 * MENTAL MODEL — a photographer's product table, not a videogame scene:
 * The device's front face and wheel are *dyed metal* (metalness ≈ 1.0). A metal
 * has almost no diffuse colour of its own; what you see is `albedo × environment`.
 * So the brightness of the iPod comes FIRST from the surrounding studio (the `env`
 * softboxes), and the three hard spots only *shape* — they carve highlights and a
 * separation rim, they never floodlight.
 */

/**
 * TresJS/cientos `<Environment preset>` values — kept as a literal union that
 * matches cientos' `EnvironmentPresetsType` exactly so the rig configs can be
 * passed straight through to the <Environment> prop with no cast.
 */
export type EnvironmentPreset =
	| 'sunset'
	| 'studio'
	| 'city'
	| 'umbrellas'
	| 'night'
	| 'forest'
	| 'snow'
	| 'dawn'
	| 'hangar'
	| 'urban'
	| 'modern'
	| 'shangai';

export const ENVIRONMENT_PRESETS: readonly EnvironmentPreset[] = [
	'sunset',
	'studio',
	'city',
	'umbrellas',
	'night',
	'forest',
	'snow',
	'dawn',
	'hangar',
	'urban',
	'modern',
	'shangai',
] as const;

/** A hard, shaping light (key / fill / rim). Position is a studio coordinate in device units. */
export interface SpotSpec {
	color: string;
	intensity: number;
	position: [number, number, number];
	/** Cone half-angle (radians). Tighter = a directional kicker; wider = a wash. */
	angle: number;
	/** 0 = hard edge, 1 = fully soft falloff. */
	penumbra: number;
	castShadow?: boolean;
}

/** A soft emissive panel in the environment — the wall the metal actually mirrors. */
export interface SoftboxSpec {
	color: string;
	intensity: number;
	position: [number, number, number];
	scale: [number, number, number];
}

/** The three named, shapeable spots of the rig. */
export type SpotRole = 'key' | 'fill' | 'rim';

export interface StudioLightingConfig {
	name: string;
	ambient: { color: string; intensity: number };
	key: SpotSpec;
	fill: SpotSpec;
	rim: SpotSpec;
	env: {
		preset: EnvironmentPreset;
		/** Master dial for how bright the metal reads — the env *is* the metal's brightness. */
		intensity: number;
		blur: number;
		softboxes: SoftboxSpec[];
	};
}

/**
 * The named default rig — "Apple Product".
 * Brightness comes first from a filled studio environment; the direct spots only
 * add soft shaping — never clipping. The big soft `frontFill` softbox (+Z, between
 * device and lens) is what the silver face mirrors back at the camera.
 */
export const APPLE_PRODUCT_RIG: StudioLightingConfig = {
	name: 'Apple Product',
	ambient: { color: '#eef1f5', intensity: 0.35 },
	key: {
		color: '#FFF5E0',
		intensity: 120,
		position: [9, 13, 11],
		angle: 0.35,
		penumbra: 1.0,
		castShadow: true,
	},
	fill: {
		color: '#d8e8ff',
		intensity: 80,
		position: [-11, 5, 9],
		angle: 0.55,
		penumbra: 0.95,
	},
	rim: {
		color: '#D8E8FF',
		intensity: 110,
		position: [-6, 7, -8],
		angle: 0.5,
		penumbra: 0.98,
	},
	env: {
		preset: 'studio',
		intensity: 1.25,
		blur: 0.4,
		softboxes: [
			{
				color: '#f8fafc',
				intensity: 0.85,
				position: [0, 1.5, 9.5],
				scale: [30, 38, 1],
			},
			{
				color: '#ffffff',
				intensity: 0.75,
				position: [0, 9, 1],
				scale: [14, 0.5, 1],
			},
			{
				color: '#fff4e6',
				intensity: 0.65,
				position: [6, 4, 4],
				scale: [7, 4, 1],
			},
			{
				color: '#e6f0ff',
				intensity: 0.6,
				position: [-6, 2, 4],
				scale: [7, 4, 1],
			},
			{
				color: '#000000',
				intensity: 0.8,
				position: [0, -2, -10],
				scale: [20, 20, 1],
			},
			{
				color: '#f0f0f0',
				intensity: 0.35,
				position: [0, -5, 2],
				scale: [12, 1.5, 1],
			},
		],
	},
};

/**
 * "Designer Dark" — a low-key, editorial hero rig. Drops the floor to near-black
 * and carves the device out with a single punchy warm key and a hard cool rim.
 */
export const DESIGNER_DARK_RIG: StudioLightingConfig = {
	name: 'Designer Dark',
	ambient: { color: '#0a0e16', intensity: 0.16 },
	key: {
		color: '#fff0d6',
		intensity: 240,
		position: [11, 9, 8],
		angle: 0.28,
		penumbra: 0.9,
		castShadow: true,
	},
	fill: { color: '#1a2740', intensity: 34, position: [-12, 3, 7], angle: 0.6, penumbra: 1.0 },
	rim: {
		color: '#cfe6ff',
		intensity: 260,
		position: [-7, 6, -9],
		angle: 0.4,
		penumbra: 0.95,
	},
	env: {
		preset: 'night',
		intensity: 0.4,
		blur: 0.5,
		softboxes: [
			{
				color: '#10141c',
				intensity: 0.45,
				position: [0, 1.5, 9.5],
				scale: [30, 38, 1],
			},
			{
				color: '#dbe8ff',
				intensity: 1.3,
				position: [0, 8, 2],
				scale: [16, 0.4, 1],
			},
			{
				color: '#ffce9e',
				intensity: 0.85,
				position: [6, 3, 4],
				scale: [5, 3, 1],
			},
			{
				color: '#000000',
				intensity: 1.0,
				position: [0, -2, -10],
				scale: [22, 22, 1],
			},
		],
	},
};

/**
 * "Edge Noir" — the boundary-pushing dark rig for black-on-black. The field stays
 * near-black and the device is *drawn*, not lit — two opposed hard rims trace the
 * silhouette from behind, twin horizon softboxes rake the chrome edges from both
 * sides.
 */
export const EDGE_NOIR_RIG: StudioLightingConfig = {
	name: 'Edge Noir',
	ambient: { color: '#06080d', intensity: 0.1 },
	key: {
		color: '#ffe9c4',
		intensity: 150,
		position: [10, 8, 9],
		angle: 0.24,
		penumbra: 0.85,
		castShadow: true,
	},
	fill: {
		color: '#9fc4ff',
		intensity: 210,
		position: [8, 5, -9],
		angle: 0.34,
		penumbra: 0.9,
	},
	rim: {
		color: '#e3f0ff',
		intensity: 340,
		position: [-7, 7, -9],
		angle: 0.36,
		penumbra: 0.9,
	},
	env: {
		preset: 'night',
		intensity: 0.3,
		blur: 0.45,
		softboxes: [
			{
				color: '#0a0d13',
				intensity: 0.35,
				position: [0, 1.5, 9.5],
				scale: [30, 38, 1],
			},
			{
				color: '#e8f1ff',
				intensity: 1.6,
				position: [-7, 5, 1],
				scale: [0.5, 18, 1],
			},
			{
				color: '#e8f1ff',
				intensity: 1.6,
				position: [7, 5, 1],
				scale: [0.5, 18, 1],
			},
			{
				color: '#dbe8ff',
				intensity: 1.2,
				position: [0, 8.5, 1],
				scale: [16, 0.4, 1],
			},
			{
				color: '#000000',
				intensity: 1.0,
				position: [0, -2, -10],
				scale: [24, 24, 1],
			},
		],
	},
};

/**
 * "Natural Light" — the window-daylight product template. A big warm window wall
 * from the front-left, a cool sky bounce opposite, soft paper stage.
 */
export const NATURAL_LIGHT_RIG: StudioLightingConfig = {
	name: 'Natural Light',
	ambient: { color: '#f2f3f5', intensity: 0.5 },
	key: {
		color: '#fff3df',
		intensity: 130,
		position: [-9, 12, 10],
		angle: 0.42,
		penumbra: 1.0,
		castShadow: true,
	},
	fill: { color: '#e2ecf8', intensity: 70, position: [10, 6, 8], angle: 0.6, penumbra: 1.0 },
	rim: { color: '#eef4fc', intensity: 80, position: [0, 9, -7], angle: 0.5, penumbra: 1.0 },
	env: {
		preset: 'city',
		intensity: 1.1,
		blur: 0.55,
		softboxes: [
			{
				color: '#f7f4ed',
				intensity: 1.0,
				position: [-4, 3, 9],
				scale: [30, 38, 1],
			},
			{
				color: '#fdf3e3',
				intensity: 0.85,
				position: [-8, 5, 4],
				scale: [9, 14, 1],
			},
			{
				color: '#dfe9f4',
				intensity: 0.55,
				position: [8, 3, 4],
				scale: [8, 8, 1],
			},
			{
				color: '#ffffff',
				intensity: 0.6,
				position: [0, 9, 1],
				scale: [14, 0.5, 1],
			},
			{
				color: '#3a3833',
				intensity: 0.6,
				position: [4, -1, -10],
				scale: [18, 18, 1],
			},
			{
				color: '#efe9de',
				intensity: 0.4,
				position: [0, -5, 2],
				scale: [12, 1.5, 1],
			},
		],
	},
};

/**
 * A neutral, recessive rig for the "Lights Off / Technical" flat view. The device
 * materials are swapped to flat/unlit in the renderer, so this rig only needs to
 * keep the LCD legible and the field calm.
 */
export const FLAT_TECHNICAL_RIG: StudioLightingConfig = {
	name: 'Technical Flat',
	ambient: { color: '#ffffff', intensity: 1.0 },
	key: { color: '#ffffff', intensity: 0, position: [0, 10, 10], angle: 0.4, penumbra: 1 },
	fill: { color: '#ffffff', intensity: 0, position: [-10, 5, 9], angle: 0.5, penumbra: 1 },
	rim: { color: '#ffffff', intensity: 0, position: [-6, 7, -8], angle: 0.5, penumbra: 1 },
	env: { preset: 'studio', intensity: 0, blur: 1, softboxes: [] },
};

export interface RigPreset {
	id: string;
	label: string;
	config: StudioLightingConfig;
	/** Stage/backdrop colour that completes the look. */
	stage?: string;
}

export const RIG_PRESETS: readonly RigPreset[] = [
	{ id: 'apple', label: 'Apple', config: APPLE_PRODUCT_RIG, stage: '#FFFFFF' },
	{ id: 'natural', label: 'Natural Light', config: NATURAL_LIGHT_RIG, stage: '#EDEAE3' },
	{ id: 'dark', label: 'Designer Dark', config: DESIGNER_DARK_RIG, stage: '#0B0D12' },
	{ id: 'edge-noir', label: 'Edge Noir', config: EDGE_NOIR_RIG, stage: '#050608' },
] as const;

/** Deep-clone a config so the cockpit edits a private copy, never the shared default. */
export function cloneLightingConfig(config: StudioLightingConfig): StudioLightingConfig {
	return {
		name: config.name,
		ambient: { ...config.ambient },
		key: { ...config.key, position: [...config.key.position] },
		fill: { ...config.fill, position: [...config.fill.position] },
		rim: { ...config.rim, position: [...config.rim.position] },
		env: {
			...config.env,
			softboxes: config.env.softboxes.map((s) => ({
				...s,
				position: [...s.position],
				scale: [...s.scale],
			})),
		},
	};
}

const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
const num = (v: unknown, fallback: number): number =>
	typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const hex = (v: unknown, fallback: string): string =>
	typeof v === 'string' && HEX.test(v) ? v : fallback;
const triple = (v: unknown, fallback: [number, number, number]): [number, number, number] =>
	Array.isArray(v) && v.length === 3
		? [num(v[0], fallback[0]), num(v[1], fallback[1]), num(v[2], fallback[2])]
		: fallback;

function sanitizeSpot(v: unknown, fallback: SpotSpec): SpotSpec {
	const c = (v ?? {}) as Partial<SpotSpec>;
	return {
		color: hex(c.color, fallback.color),
		intensity: Math.max(0, num(c.intensity, fallback.intensity)),
		position: triple(c.position, fallback.position),
		angle: Math.min(Math.max(num(c.angle, fallback.angle), 0), Math.PI / 2),
		penumbra: Math.min(Math.max(num(c.penumbra, fallback.penumbra), 0), 1),
		castShadow: typeof c.castShadow === 'boolean' ? c.castShadow : fallback.castShadow,
	};
}

/**
 * Tolerant validator for a config loaded from localStorage. Any malformed field
 * falls back to the Designer Dark default so a corrupt blob heals to the factory
 * look instead of silently switching the studio's mood.
 */
export function sanitizeLightingConfig(value: unknown): StudioLightingConfig {
	const base = DESIGNER_DARK_RIG;
	if (typeof value !== 'object' || value === null) return cloneLightingConfig(base);
	const c = value as Partial<StudioLightingConfig>;
	const env = (c.env ?? {}) as Partial<StudioLightingConfig['env']>;
	const preset = ENVIRONMENT_PRESETS.includes(env.preset as EnvironmentPreset)
		? (env.preset as EnvironmentPreset)
		: base.env.preset;

	return {
		name: typeof c.name === 'string' ? c.name : base.name,
		ambient: {
			color: hex(c.ambient?.color, base.ambient.color),
			intensity: Math.max(0, num(c.ambient?.intensity, base.ambient.intensity)),
		},
		key: sanitizeSpot(c.key, base.key),
		fill: sanitizeSpot(c.fill, base.fill),
		rim: sanitizeSpot(c.rim, base.rim),
		env: {
			preset,
			intensity: Math.max(0, num(env.intensity, base.env.intensity)),
			blur: Math.min(Math.max(num(env.blur, base.env.blur), 0), 1),
			softboxes: Array.isArray(env.softboxes)
				? env.softboxes.map((s, i) => {
						const fb = base.env.softboxes[i] ?? base.env.softboxes[0];
						const sb = (s ?? {}) as Partial<SoftboxSpec>;
						return {
							color: hex(sb.color, fb.color),
							intensity: Math.max(0, num(sb.intensity, fb.intensity)),
							position: triple(sb.position, fb.position),
							scale: triple(sb.scale, fb.scale),
						};
					})
				: base.env.softboxes.map((s) => ({
						...s,
						position: [...s.position],
						scale: [...s.scale],
					})),
		},
	};
}
