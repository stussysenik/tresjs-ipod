<script setup lang="ts">
/**
 * IpodColorCockpit — the monochrome color cockpit, the centerpiece of the studio.
 *
 * Faithful to the original's color cockpit. Design language: principled subtraction.
 * A single white card framed by one hairline, black type, no shadow stack — an
 * industrial control strip. Every body part is one thin row you can recolor; the
 * helper tools (preloaded Black/White, derive, shuffle, favorites) make quick-swapping
 * a one-tap gesture. The data drives the UI: parts, presets, and favorites are plain
 * arrays routed to the same store actions the workbench uses.
 */
import { computed, ref, watch, onMounted } from 'vue';
import { useIpodStore } from '~/stores/ipod';
import { deriveWheelColors } from '~/lib/color';
import { parseColor, normalizeHex } from '~/lib/color-format';
import {
	IPOD_6G_BLACK,
	IPOD_6G_SILVER,
	DEFAULT_BACK_COLOR,
	DEFAULT_BEZEL_COLOR,
	CASE_CURATED_FAVORITES,
} from '~/lib/color';
import {
	BUILT_IN_THEMES,
	loadSavedThemes,
	persistSavedThemes,
	nextThemeLabel,
	rigForTheme,
	type StudioTheme,
} from '~/lib/studio-themes';
import CockpitHeader from './CockpitHeader.vue';
import ColorField from './ColorField.vue';
import ShadeStrip from './ShadeStrip.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

// ─── Preloaded finishes (the two assets that ship ready) ───────────────────────
interface FinishAsset {
	id: 'black' | 'silver';
	label: string;
	swatch: string;
	skinColor: string;
	backColor: string;
	bezelColor: string;
	bgColor: string;
	ringColor?: string;
	centerColor?: string;
}

const PRELOADED_FINISHES: readonly FinishAsset[] = [
	{
		id: 'black',
		label: 'Black',
		swatch: IPOD_6G_BLACK,
		skinColor: IPOD_6G_BLACK,
		backColor: DEFAULT_BACK_COLOR,
		bezelColor: DEFAULT_BEZEL_COLOR,
		bgColor: '#0048FF',
		ringColor: '#313030',
		centerColor: '#141212',
	},
	{
		id: 'silver',
		label: 'Silver',
		swatch: '#D6D8DA',
		skinColor: IPOD_6G_SILVER,
		backColor: DEFAULT_BACK_COLOR,
		bezelColor: DEFAULT_BEZEL_COLOR,
		bgColor: '#FFFFFF',
	},
] as const;

// ─── Body parts (one row each) ─────────────────────────────────────────────────
type PartAction = 'setSkinColor' | 'setRingColor' | 'setCenterColor' | 'setBackColor' | 'setEdgeColor' | 'setBezelColor' | 'setBgColor';

interface PartRow {
	id: string;
	label: string;
	action: PartAction;
	value: () => string;
}

const derived = computed(() => deriveWheelColors(store.presentation.skinColor));

const PARTS: readonly PartRow[] = [
	{ id: 'case', label: 'Case', action: 'setSkinColor', value: () => store.presentation.skinColor },
	{ id: 'ring', label: 'Wheel', action: 'setRingColor', value: () => store.presentation.ringColor || derived.value.gradient.via },
	{ id: 'center', label: 'Center', action: 'setCenterColor', value: () => store.presentation.centerColor || derived.value.centerGradient.via },
	{ id: 'back', label: 'Back', action: 'setBackColor', value: () => store.presentation.backColor },
	{ id: 'edge', label: 'Edges', action: 'setEdgeColor', value: () => store.presentation.edgeColor || store.presentation.backColor },
	{ id: 'bezel', label: 'Bezel', action: 'setBezelColor', value: () => store.presentation.bezelColor },
	{ id: 'bg', label: 'Stage', action: 'setBgColor', value: () => store.presentation.bgColor },
];

// ─── Curated full-device looks ─────────────────────────────────────────────────
interface DeviceLook {
	id: string;
	label: string;
	skinColor: string;
	backColor: string;
	bezelColor: string;
	bgColor: string;
}

const CURATED_LOOKS: readonly DeviceLook[] = [
	{ id: 'graphite', label: 'Graphite', skinColor: '#2A2D31', backColor: DEFAULT_BACK_COLOR, bezelColor: '#070809', bgColor: '#0B0D12' },
	{ id: 'bondi', label: 'Bondi', skinColor: '#0E7C9B', backColor: DEFAULT_BACK_COLOR, bezelColor: '#06171D', bgColor: '#F2F6F7' },
	{ id: 'crimson', label: 'Crimson', skinColor: '#B5121B', backColor: DEFAULT_BACK_COLOR, bezelColor: '#1A0606', bgColor: '#FBEDED' },
	{ id: 'gold', label: 'Gold', skinColor: '#C9A86A', backColor: DEFAULT_BACK_COLOR, bezelColor: '#1A1408', bgColor: '#FAF6EE' },
	{ id: 'cobalt', label: 'Cobalt', skinColor: '#2B4C8C', backColor: DEFAULT_BACK_COLOR, bezelColor: '#070B16', bgColor: '#EEF1F8' },
	{ id: 'sage', label: 'Sage', skinColor: '#7E8C6A', backColor: DEFAULT_BACK_COLOR, bezelColor: '#10130C', bgColor: '#F2F4ED' },
] as const;

// ─── Color math (deterministic harmony) ────────────────────────────────────────
function hexToHsl(hex: string): [number, number, number] {
	const c = parseColor(hex) ?? '#000000';
	const r = parseInt(c.slice(1, 3), 16) / 255;
	const g = parseInt(c.slice(3, 5), 16) / 255;
	const b = parseInt(c.slice(5, 7), 16) / 255;
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if (max === min) return [0, 0, l * 100];
	const dd = max - min;
	const s = l > 0.5 ? dd / (2 - max - min) : dd / (max + min);
	let h = 0;
	if (max === r) h = (g - b) / dd + (g < b ? 6 : 0);
	else if (max === g) h = (b - r) / dd + 2;
	else h = (r - g) / dd + 4;
	return [(h * 60 + 360) % 360, s * 100, l * 100];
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
	const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
	return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

const clampL = (l: number) => Math.max(6, Math.min(95, l));

function dedupeShades(shades: string[]): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const s of shades) {
		const key = normalizeHex(s);
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(s);
	}
	return out;
}

interface PartPalette {
	case: string;
	ring: string;
	center: string;
	back: string;
	edge: string;
	bezel: string;
	stage: string;
}

const palette = computed<PartPalette>(() => ({
	case: store.presentation.skinColor,
	ring: store.presentation.ringColor || derived.value.gradient.via,
	center: store.presentation.centerColor || derived.value.centerGradient.via,
	back: store.presentation.backColor,
	edge: store.presentation.edgeColor || store.presentation.backColor,
	bezel: store.presentation.bezelColor,
	stage: store.presentation.bgColor,
}));

function deriveRelatedShades(partId: string, pal: PartPalette): string[] {
	if (partId === 'ring' || partId === 'center') {
		const w = deriveWheelColors(pal.case);
		const ladder = partId === 'ring' ? [w.gradient.from, w.gradient.via, w.gradient.to] : [w.centerGradient.from, w.centerGradient.via, w.centerGradient.to];
		return dedupeShades(ladder);
	}
	const base = partId === 'back' ? pal.back : partId === 'edge' ? pal.edge : partId === 'bezel' ? pal.bezel : partId === 'bg' ? pal.stage : pal.case;
	const [h, s, l] = hexToHsl(base);
	const shades = [-22, -11, 11, 22].map((dl) => hslToHex(h, s, clampL(l + dl)));
	shades.push(hslToHex((h + 24) % 360, s, clampL(l)));
	return dedupeShades(shades);
}

// ─── Actions ───────────────────────────────────────────────────────────────────
function setPart(action: PartAction, hex: string) {
	store[action](hex);
}

const activeFinish = computed(() => {
	const skin = normalizeHex(store.presentation.skinColor);
	return PRELOADED_FINISHES.find((f) => normalizeHex(f.skinColor) === skin)?.id;
});

function applyFinish(f: FinishAsset) {
	store.setSkinColor(f.skinColor);
	store.setBackColor(f.backColor);
	store.setEdgeColor(f.backColor);
	store.setBezelColor(f.bezelColor);
	store.setBgColor(f.bgColor);
	const d = deriveWheelColors(f.skinColor);
	store.setRingColor(f.ringColor ?? d.gradient.via);
	store.setCenterColor(f.centerColor ?? d.centerGradient.via);
}

function applyLook(look: DeviceLook) {
	store.setSkinColor(look.skinColor);
	store.setBackColor(look.backColor);
	store.setEdgeColor(look.backColor);
	store.setBezelColor(look.bezelColor);
	store.setBgColor(look.bgColor);
	const d = deriveWheelColors(look.skinColor);
	store.setRingColor(d.gradient.via);
	store.setCenterColor(d.centerGradient.via);
}

function randomCaseHex(): string {
	const h = Math.floor(Math.random() * 360);
	const s = 45 + Math.floor(Math.random() * 40);
	const l = 38 + Math.floor(Math.random() * 30);
	return hslToHex(h, s, l);
}

function randomCompatibleLook(): DeviceLook {
	const baseH = Math.floor(Math.random() * 360);
	const s = 45 + Math.floor(Math.random() * 35);
	const l = 38 + Math.floor(Math.random() * 26);
	const skinColor = hslToHex(baseH, s, l);
	const accentH = (baseH + (Math.random() < 0.5 ? 32 : -32) + 360) % 360;
	const lightStage = l < 50;
	const bgColor = lightStage ? hslToHex(accentH, 10, 94) : hslToHex(accentH, 16, 10);
	const bezelColor = hslToHex(baseH, 18, 8);
	return { id: 'random', label: 'Random', skinColor, backColor: DEFAULT_BACK_COLOR, bezelColor, bgColor };
}

function deriveWheelFromCase() {
	store.setRingColor(derived.value.gradient.via);
	store.setCenterColor(derived.value.centerGradient.via);
}

function shuffle() {
	const next = randomCaseHex();
	store.setSkinColor(next);
	const d = deriveWheelColors(next);
	store.setRingColor(d.gradient.via);
	store.setCenterColor(d.centerGradient.via);
}

// ─── Themes ────────────────────────────────────────────────────────────────────
const savedThemes = ref<StudioTheme[]>([]);
onMounted(() => {
	savedThemes.value = loadSavedThemes();
});

const allThemes = computed(() => [...BUILT_IN_THEMES, ...savedThemes.value]);

function applyTheme(theme: StudioTheme) {
	const c = theme.colors;
	store.setSkinColor(c.skinColor);
	store.setRingColor(c.ringColor);
	store.setCenterColor(c.centerColor);
	store.setBackColor(c.backColor);
	store.setEdgeColor(c.edgeColor);
	store.setBezelColor(c.bezelColor);
	store.setBgColor(c.bgColor);
	store.setLighting(rigForTheme(theme));
}

function saveCurrentTheme() {
	const d = derived.value;
	const theme: StudioTheme = {
		id: `theme-${Date.now().toString(36)}`,
		label: nextThemeLabel(allThemes.value),
		colors: {
			skinColor: store.presentation.skinColor,
			ringColor: store.presentation.ringColor || d.gradient.via,
			centerColor: store.presentation.centerColor || d.centerGradient.via,
			backColor: store.presentation.backColor,
			edgeColor: store.presentation.edgeColor || store.presentation.backColor,
			bezelColor: store.presentation.bezelColor,
			bgColor: store.presentation.bgColor,
		},
		rigName: store.studio.lighting.name,
	};
	const next = [...savedThemes.value, theme];
	savedThemes.value = next;
	persistSavedThemes(next);
}

function deleteTheme(id: string) {
	const next = savedThemes.value.filter((t) => t.id !== id);
	savedThemes.value = next;
	persistSavedThemes(next);
}

function themeActive(theme: StudioTheme): boolean {
	const c = theme.colors;
	const pal = palette.value;
	return (
		normalizeHex(c.skinColor) === normalizeHex(pal.case) &&
		normalizeHex(c.bgColor) === normalizeHex(pal.stage) &&
		normalizeHex(c.ringColor) === normalizeHex(pal.ring)
	);
}

function lookActive(look: DeviceLook): boolean {
	const pal = palette.value;
	return (
		normalizeHex(look.skinColor) === normalizeHex(pal.case) &&
		normalizeHex(look.bezelColor) === normalizeHex(pal.bezel) &&
		normalizeHex(look.bgColor) === normalizeHex(pal.stage)
	);
}
</script>

<template>
	<div class="cockpit">
		<CockpitHeader :index="props.index" title="Color" />

		{/* Finish — the preloaded assets */}
		<div class="section">
			<Label>Finish</Label>
			<div class="finish-row">
				<button
					v-for="f in PRELOADED_FINISHES"
					:key="f.id"
					type="button"
					class="finish"
					:class="{ 'finish--active': activeFinish === f.id }"
					@click="applyFinish(f)"
				>
					<span class="finish-swatch" :style="{ backgroundColor: f.swatch }" />
					{{ f.label }}
				</button>
			</div>
		</div>

		{/* Themes — complete saved looks */}
		<div class="section">
			<div class="section-head">
				<Label>Themes</Label>
				<HelperButton @click="saveCurrentTheme">+ Save</HelperButton>
			</div>
			<div class="theme-grid">
				<span v-for="theme in allThemes" :key="theme.id" class="theme-wrap">
					<button
						type="button"
						class="theme"
						:class="{ 'theme--active': themeActive(theme) }"
						:aria-pressed="themeActive(theme)"
						:aria-label="`Apply ${theme.label} theme`"
						@click="applyTheme(theme)"
					>
						<span class="theme-dots">
							<span
								v-for="(c, i) in [theme.colors.skinColor, theme.colors.ringColor, theme.colors.bgColor]"
								:key="i"
								class="theme-dot"
								:style="{ backgroundColor: c }"
							/>
						</span>
						{{ theme.label }}
					</button>
					<button
						v-if="!theme.builtIn"
						type="button"
						class="theme-delete"
						:aria-label="`Delete ${theme.label} theme`"
						@click="deleteTheme(theme.id)"
					>
						×
					</button>
				</span>
			</div>
		</div>

		{/* Per-part color rows */}
		<div class="section parts">
			<div v-for="part in PARTS" :key="part.id" class="part">
				<div class="part-row">
					<span class="part-label">{{ part.label }}</span>
					<div class="part-controls">
						<ColorField :value="part.value()" :label="part.label" @commit="setPart(part.action, $event)" />
						<label class="native-swatch" :style="{ backgroundColor: (parseColor(part.value()) ?? '#000').toLowerCase() }">
							<input
								type="color"
								:value="(parseColor(part.value()) ?? '#000').toLowerCase()"
								class="native-input"
								:aria-label="`${part.label} color`"
								@input="setPart(part.action, ($event.target as HTMLInputElement).value)"
							/>
						</label>
					</div>
				</div>
				<ShadeStrip :shades="deriveRelatedShades(part.id, palette)" :current="part.value()" :label="part.label" @pick="setPart(part.action, $event)" />
			</div>
		</div>

		{/* Combinations — full-device palettes */}
		<div class="section">
			<Label>Combinations</Label>
			<div class="combo-grid">
				<button
					v-for="look in CURATED_LOOKS"
					:key="look.id"
					type="button"
					class="combo"
					:class="{ 'combo--active': lookActive(look) }"
					:aria-pressed="lookActive(look)"
					:aria-label="`Apply ${look.label} combination`"
					@click="applyLook(look)"
				>
					<span class="combo-dots">
						<span
							v-for="(c, i) in [look.skinColor, deriveWheelColors(look.skinColor).gradient.via, deriveWheelColors(look.skinColor).centerGradient.via, look.backColor, look.bezelColor]"
							:key="i"
							class="combo-dot"
							:style="{ backgroundColor: c }"
						/>
					</span>
					<span class="combo-label">{{ look.label }}</span>
				</button>
			</div>
		</div>

		{/* Quick favorites — one-tap case swaps */}
		<div class="section">
			<Label>Quick</Label>
			<div class="quick-grid">
				<button
					v-for="fav in CASE_CURATED_FAVORITES.slice(0, 8)"
					:key="fav.value"
					type="button"
					class="quick-chip"
					:class="{ 'quick-chip--active': normalizeHex(fav.value) === normalizeHex(store.presentation.skinColor) }"
					:title="fav.label"
					:aria-label="`Case ${fav.label}`"
					:style="{ backgroundColor: fav.value }"
					@click="() => {
						store.setSkinColor(fav.value);
						const d = deriveWheelColors(fav.value);
						store.setRingColor(d.gradient.via);
						store.setCenterColor(d.centerGradient.via);
					}"
				/>
			</div>
		</div>

		{/* Helper actions */}
		<div class="helpers">
			<HelperButton @click="deriveWheelFromCase">Derive wheel</HelperButton>
			<span class="divider" />
			<HelperButton @click="shuffle">Shuffle case</HelperButton>
			<span class="divider" />
			<HelperButton @click="applyLook(randomCompatibleLook())">Random look</HelperButton>
		</div>
	</div>
</template>

<script lang="ts">
import { defineComponent, h } from 'vue';
const Label = defineComponent({
	setup(_, { slots }) {
		return () => h('span', { class: 'mini-label' }, slots.default?.());
	},
});
const HelperButton = defineComponent({
	emits: ['click'],
	setup(_, { emit, slots }) {
		return () => h('button', { type: 'button', class: 'helper', onClick: () => emit('click') }, slots.default?.());
	},
});
</script>

<style scoped>
.cockpit {
	pointer-events: auto;
	width: 100%;
	user-select: none;
	border-radius: 14px;
	border: 1px solid rgba(0, 0, 0, 0.09);
	background: rgba(255, 255, 255, 0.95);
	backdrop-filter: blur(8px);
}

.section {
	border-bottom: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.75rem 0.875rem 0.625rem;
}

.section-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

/* ── finish ── */
.finish-row {
	display: flex;
	gap: 6px;
	margin-top: 8px;
}

.finish {
	display: flex;
	flex: 1;
	align-items: center;
	gap: 8px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 8px;
	padding: 0.375rem 0.625rem;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	background: transparent;
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.finish:hover {
	border-color: rgba(0, 0, 0, 0.25);
	color: rgba(0, 0, 0, 0.8);
}

.finish--active {
	border-color: rgba(0, 0, 0, 0.8);
	color: #000;
}

.finish-swatch {
	height: 12px;
	width: 12px;
	border-radius: 50%;
	border: 1px solid rgba(0, 0, 0, 0.15);
}

/* ── themes ── */
.theme-grid {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin-top: 8px;
}

.theme-wrap {
	position: relative;
}

.theme {
	display: flex;
	align-items: center;
	gap: 6px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 8px;
	padding: 4px 8px;
	font-size: 10px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	background: transparent;
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.theme:hover {
	border-color: rgba(0, 0, 0, 0.25);
	color: rgba(0, 0, 0, 0.8);
}

.theme--active {
	border-color: rgba(0, 0, 0, 0.8);
	color: #000;
}

.theme-dots {
	display: flex;
}

.theme-dot {
	height: 10px;
	width: 10px;
	margin-left: -2px;
	border-radius: 50%;
	border: 1px solid rgba(0, 0, 0, 0.15);
}

.theme-dot:first-child {
	margin-left: 0;
}

.theme-delete {
	position: absolute;
	top: -4px;
	right: -4px;
	display: none;
	height: 14px;
	width: 14px;
	align-items: center;
	justify-content: center;
	border-radius: 50%;
	border: 1px solid rgba(0, 0, 0, 0.15);
	background: #fff;
	font-size: 8px;
	line-height: 1;
	color: rgba(0, 0, 0, 0.5);
	cursor: pointer;
}

.theme-wrap:hover .theme-delete {
	display: flex;
}

/* ── parts ── */
.parts {
	padding: 0.75rem 1rem 0.625rem;
}

.part {
	padding: 6px 0;
}

.part-row {
	display: flex;
	height: 28px;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
}

.part-label {
	font-size: 12px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.6);
}

.part-controls {
	display: flex;
	align-items: center;
	gap: 12px;
}

.native-swatch {
	position: relative;
	height: 24px;
	width: 24px;
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.15);
	cursor: pointer;
}

.native-input {
	position: absolute;
	inset: 0;
	height: 100%;
	width: 100%;
	cursor: pointer;
	opacity: 0;
}

/* ── combinations ── */
.combo-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 6px;
	margin-top: 8px;
}

.combo {
	display: flex;
	flex-direction: column;
	gap: 4px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 8px;
	padding: 6px 8px;
	background: transparent;
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.combo:hover {
	border-color: rgba(0, 0, 0, 0.25);
}

.combo--active {
	border-color: rgba(0, 0, 0, 0.8);
}

.combo-dots {
	display: flex;
}

.combo-dot {
	height: 10px;
	width: 10px;
	margin-left: -2px;
	border-radius: 50%;
	border: 1px solid rgba(0, 0, 0, 0.15);
}

.combo-dot:first-child {
	margin-left: 0;
}

.combo-label {
	text-align: left;
	font-size: 10px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
}

.combo--active .combo-label {
	color: #000;
}

/* ── quick ── */
.quick-grid {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin-top: 8px;
}

.quick-chip {
	height: 20px;
	width: 20px;
	border-radius: 50%;
	border: 1px solid rgba(0, 0, 0, 0.15);
	cursor: pointer;
	transition: transform 0.15s;
}

.quick-chip:hover {
	transform: scale(1.1);
}

.quick-chip--active {
	border-color: rgba(0, 0, 0, 0.7);
}

/* ── helpers ── */
.helpers {
	display: flex;
	align-items: center;
	gap: 12px;
	border-top: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.625rem 0.875rem;
}

.helper {
	border: none;
	background: transparent;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	cursor: pointer;
	transition: color 0.15s;
}

.helper:hover {
	color: #000;
}

.divider {
	height: 12px;
	width: 1px;
	background: rgba(0, 0, 0, 0.1);
}

.mini-label {
	font-size: 9px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.18em;
	color: rgba(0, 0, 0, 0.35);
}
</style>
