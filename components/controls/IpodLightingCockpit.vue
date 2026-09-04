<script setup lang="ts">
/**
 * IpodLightingCockpit - the "Phase 3 dev panel" the rig was designed to grow into.
 * Same control-strip design language as the color cockpit: one white card, a single
 * hairline, black type, tabular-nums readouts. Every dial drives the store
 * (`setLighting` / `updateLightingSpot`) so the live canvas, the persisted model,
 * and the WYSIWYG export all read the exact same numbers - deterministic by value.
 *
 * Faithful to the original's lighting cockpit. Header carries the one-tap
 * Lights Off / Technical switch. While it's on, the shaping dials are dimmed.
 */
import { computed, ref, defineComponent, h } from 'vue';
import { useIpodStore } from '~/stores/ipod';
import { RIG_PRESETS, ENVIRONMENT_PRESETS, type SpotRole, type SpotSpec } from '~/lib/lighting';
import CockpitHeader from './CockpitHeader.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

const lighting = computed(() => store.studio.lighting);
const technicalFlat = computed(() => store.studio.technicalFlat);
const dimmed = computed(() => technicalFlat.value);

// The named rig this config is based on - source of truth for per-section "reset".
const defaults = computed(() => {
	const match = RIG_PRESETS.find((p) => p.config.name === lighting.value.name);
	return match?.config ?? RIG_PRESETS[0].config;
});

// Dev "Back finish" dial - stage-local, not persisted (mirror ↔ brushed).
const BACK_FINISH_DEFAULT = 0.13;
const BACK_FINISH_MIRROR = 0.05;
const backRoughness = ref(BACK_FINISH_DEFAULT);

const SPOTS: readonly { role: SpotRole; label: string; hint: string }[] = [
	{ role: 'key', label: 'Key', hint: 'Warm soft top-right' },
	{ role: 'fill', label: 'Fill', hint: 'Cool, opens the shadows' },
	{ role: 'rim', label: 'Rim', hint: 'Separation edge from behind' },
] as const;

function patchSpot(role: SpotRole, patch: Partial<SpotSpec>) {
	const spot = { ...lighting.value[role], ...patch };
	if (patch.position) spot.position = [...patch.position] as [number, number, number];
	store.updateLightingSpot(role, { color: spot.color, intensity: spot.intensity });
	// Position/angle/penumbra live on the full config - commit the whole lighting object.
	store.setLighting({
		...lighting.value,
		[role]: spot,
	});
}

function setAxis(role: SpotRole, axis: 0 | 1 | 2, v: number) {
	const pos = [...lighting.value[role].position] as [number, number, number];
	pos[axis] = v;
	patchSpot(role, { position: pos });
}

function resetRig() {
	store.setRigPreset(store.activeRigId === 'custom' ? 'dark' : store.activeRigId);
}

// ── Inline render primitives (defined in setup so the template shares one module) -
const Label = defineComponent({
	setup(_, { slots }) {
		return () => h('span', { class: 'mini-label' }, slots.default?.());
	},
});

/** A collapsible tuning section - collapsed by default so the cockpit's ONE message
 *  stays "pick a rig". Hint shows only when open. */
const Section = defineComponent({
	props: { title: { type: String, required: true }, hint: { type: String, default: '' } },
	setup(props, { slots }) {
		const open = ref(false);
		return () =>
			h('details', { class: 'section', open: open.value }, [
				h('summary', { class: 'section-summary' }, [
					h('span', { class: 'section-title' }, [
						h('span', { class: 'chevron' }, '›'),
						h(Label, null, () => [props.title]),
					]),
					h('span', { class: 'section-right' }, [
						props.hint ? h('span', { class: 'section-hint' }, props.hint) : null,
					]),
				]),
				h('div', { class: 'section-body' }, slots.default?.()),
			]);
	},
});

const Slider = defineComponent({
	props: {
		label: { type: String, required: true },
		modelValue: { type: Number, required: true },
		min: { type: Number, default: 0 },
		max: { type: Number, default: 1 },
		step: { type: Number, default: 0.01 },
	},
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		const format = (v: number) => {
			if (props.step >= 1) return Math.round(v).toString();
			if (props.step >= 0.1) return v.toFixed(1);
			return v.toFixed(2);
		};
		return () =>
			h('label', { class: 'slider-row' }, [
				h('span', { class: 'slider-label' }, props.label),
				h('input', {
					type: 'range',
					min: props.min,
					max: props.max,
					step: props.step,
					value: props.modelValue,
					class: 'slider-input',
					'aria-label': props.label,
					onInput: (e: Event) => emit('update:modelValue', Number((e.target as HTMLInputElement).value)),
				}),
				h('span', { class: 'slider-value' }, format(props.modelValue)),
			]);
	},
});

const ColorRow = defineComponent({
	props: { label: { type: String, required: true }, modelValue: { type: String, required: true } },
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		return () =>
			h('label', { class: 'color-row' }, [
				h('span', { class: 'color-label' }, props.label),
				h('span', { class: 'color-controls' }, [
					h('span', { class: 'color-hex' }, props.modelValue),
					h(
						'span',
						{ class: 'swatch', style: { backgroundColor: props.modelValue } },
						h('input', {
							type: 'color',
							value: props.modelValue,
							class: 'swatch-input',
							'aria-label': props.label + ' color',
							onInput: (e: Event) => emit('update:modelValue', (e.target as HTMLInputElement).value),
						}),
					),
				]),
			]);
	},
});

const PresetRow = defineComponent({
	props: { modelValue: { type: String, required: true } },
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		return () =>
			h('label', { class: 'color-row' }, [
				h('span', { class: 'color-label' }, 'Preset'),
				h(
					'select',
					{
						class: 'select',
						value: props.modelValue,
						onChange: (e: Event) => emit('update:modelValue', (e.target as HTMLSelectElement).value),
					},
					ENVIRONMENT_PRESETS.map((p) => h('option', { key: p, value: p }, p)),
				),
			]);
	},
});

const LightSection = defineComponent({
	props: {
		label: { type: String, required: true },
		hint: { type: String, default: '' },
		spot: { type: Object, required: true },
		defaultSpot: { type: Object, required: true },
	},
	emits: ['patch'],
	setup(props, { emit }) {
		const open = ref(false);
		const resetShape = () => {
			emit('patch', {
				position: [...props.defaultSpot.position],
				angle: props.defaultSpot.angle,
				penumbra: props.defaultSpot.penumbra,
			});
		};
		return () => {
			const [x, y, z] = props.spot.position;
			return h(Section, { title: props.label, hint: props.hint }, () => [
				h(ColorRow, { label: 'Colour', modelValue: props.spot.color, 'onUpdate:modelValue': (v: string) => emit('patch', { color: v }) }),
				h(Slider, { label: 'Intensity', modelValue: props.spot.intensity, min: 0, max: 600, step: 1, 'onUpdate:modelValue': (v: number) => emit('patch', { intensity: v }) }),
				h('details', { class: 'shape', open: open.value }, [
					h('summary', { class: 'shape-summary' }, [
						h('span', { class: 'chevron' }, '›'),
						'Shape · position',
						h('button', { type: 'button', class: 'reset-link', onClick: (e: Event) => { e.preventDefault(); resetShape(); } }, '↺ reset'),
					]),
					h('div', { class: 'shape-body' }, [
						h(Slider, { label: 'X', modelValue: x, min: -30, max: 30, step: 0.1, 'onUpdate:modelValue': (v: number) => {
							const pos = [...props.spot.position]; pos[0] = v; emit('patch', { position: pos });
						}}),
						h(Slider, { label: 'Y', modelValue: y, min: -30, max: 30, step: 0.1, 'onUpdate:modelValue': (v: number) => {
							const pos = [...props.spot.position]; pos[1] = v; emit('patch', { position: pos });
						}}),
						h(Slider, { label: 'Z', modelValue: z, min: -30, max: 30, step: 0.1, 'onUpdate:modelValue': (v: number) => {
							const pos = [...props.spot.position]; pos[2] = v; emit('patch', { position: pos });
						}}),
						h(Slider, { label: 'Cone', modelValue: props.spot.angle, min: 0, max: 1.57, step: 0.01, 'onUpdate:modelValue': (v: number) => emit('patch', { angle: v }) }),
						h(Slider, { label: 'Softness', modelValue: props.spot.penumbra, min: 0, max: 1, step: 0.01, 'onUpdate:modelValue': (v: number) => emit('patch', { penumbra: v }) }),
					]),
				]),
			]);
		};
	},
});
</script>

<template>
	<div class="cockpit">
		<CockpitHeader :index="props.index" title="Light">
			<template #right>
				<button
					type="button"
					class="power"
					:class="{ 'power--on': technicalFlat }"
					:aria-pressed="technicalFlat"
					title="Flat, unlit technical view - no reflections or shadows"
					@click="store.toggleTechnicalFlat()"
				>
					<span class="dot" :class="technicalFlat ? 'dot--on' : ''" />
					{{ technicalFlat ? 'Lights Off' : 'Lights On' }}
				</button>
			</template>
		</CockpitHeader>

		<!-- Body - dimmed while flat/technical  -->
		<div class="body" :class="[dimmed ? 'body--dimmed' : '']" :aria-hidden="dimmed">
			<!-- Rig presets -->
			<Section title="Rig">
				<div class="rig-grid">
					<button
						v-for="preset in RIG_PRESETS"
						:key="preset.id"
						type="button"
						class="rig-btn"
						:class="{ 'rig-btn--active': lighting.name === preset.config.name }"
						:aria-pressed="lighting.name === preset.config.name"
						@click="store.setRigPreset(preset.id)"
					>
						{{ preset.label }}
					</button>
				</div>
			</Section>

			<!-- Back finish - dev dial  -->
			<Section title="Back finish" hint="Mirror ↔ brushed steel">
				<div class="finish-grid">
					<button
						v-for="opt in [
							{ label: 'Mirror', value: BACK_FINISH_MIRROR },
							{ label: 'Default', value: BACK_FINISH_DEFAULT },
							{ label: 'Brushed', value: 0.24 },
						]"
						:key="opt.label"
						type="button"
						class="finish-btn"
						:class="{ 'finish-btn--active': Math.abs(backRoughness - opt.value) < 0.005 }"
						:aria-pressed="Math.abs(backRoughness - opt.value) < 0.005"
						@click="backRoughness = opt.value"
					>
						{{ opt.label }}
					</button>
				</div>
				<Slider label="Roughness" :model-value="backRoughness" :min="BACK_FINISH_MIRROR" :max="0.4" :step="0.01" @update:model-value="backRoughness = $event" />
			</Section>

			<!-- Environment -->
			<Section title="Environment" hint="The wall the metal reflects - master brightness">
				<PresetRow :model-value="lighting.env.preset" @update:model-value="store.setLighting({ ...lighting, env: { ...lighting.env, preset: $event } })" />
				<Slider label="Intensity" :model-value="lighting.env.intensity" :min="0" :max="5" :step="0.05" @update:model-value="store.setLighting({ ...lighting, env: { ...lighting.env, intensity: $event } })" />
				<Slider label="Blur" :model-value="lighting.env.blur" :min="0" :max="1" :step="0.01" @update:model-value="store.setLighting({ ...lighting, env: { ...lighting.env, blur: $event } })" />
			</Section>

			<!-- Ambient -->
			<Section title="Ambient" hint="Flat base fill">
				<ColorRow label="Colour" :model-value="lighting.ambient.color" @update:model-value="store.setLighting({ ...lighting, ambient: { ...lighting.ambient, color: $event } })" />
				<Slider label="Intensity" :model-value="lighting.ambient.intensity" :min="0" :max="3" :step="0.01" @update:model-value="store.setLighting({ ...lighting, ambient: { ...lighting.ambient, intensity: $event } })" />
			</Section>

			<!-- The three shaping spots -->
			<LightSection
				v-for="s in SPOTS"
				:key="s.role"
				:label="s.label"
				:hint="s.hint"
				:spot="lighting[s.role]"
				:default-spot="defaults[s.role]"
				@patch="patchSpot(s.role, $event)"
			/>
		</div>

		<!-- Reset to the named default rig -->
		<div class="footer">
			<span class="footer-name">{{ lighting.name }}</span>
			<button type="button" class="text-btn" @click="resetRig">Reset rig</button>
		</div>
	</div>
</template>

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

.power {
	display: flex;
	align-items: center;
	gap: 8px;
	border-radius: 9999px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	padding: 4px 10px;
	font-size: 10px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.12em;
	color: rgba(0, 0, 0, 0.55);
	background: transparent;
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.power:hover {
	border-color: rgba(0, 0, 0, 0.3);
	color: rgba(0, 0, 0, 0.8);
}

.power--on {
	border-color: rgba(0, 0, 0, 0.8);
	background: #000;
	color: #fff;
}

.dot {
	height: 6px;
	width: 6px;
	border-radius: 50%;
	background: #f59e0b;
}

.dot--on {
	background: rgba(255, 255, 255, 0.9);
}

.body {
	transition: opacity 0.3s;
}

.body--dimmed {
	pointer-events: none;
	opacity: 0.4;
}

/* ── section ── */
.section {
	border-bottom: 1px solid rgba(0, 0, 0, 0.05);
	padding: 0.625rem 0.875rem;
}

.section:last-child {
	border-bottom: none;
}

.section-summary {
	display: flex;
	cursor: pointer;
	list-style: none;
	align-items: baseline;
	justify-content: space-between;
}

.section-summary::-webkit-details-marker {
	display: none;
}

.section-title {
	display: flex;
	align-items: baseline;
	gap: 6px;
}

.chevron {
	font-size: 9px;
	line-height: 1;
	color: rgba(0, 0, 0, 0.3);
	transition: transform 0.15s;
	display: inline-block;
}

.section[open] .chevron {
	transform: rotate(90deg);
}

.section-right {
	display: flex;
	align-items: baseline;
	gap: 6px;
}

.section-hint {
	font-size: 9px;
	color: rgba(0, 0, 0, 0.25);
}

.section-body {
	margin-top: 6px;
}

/* ── rig presets ── */
.rig-grid {
	display: flex;
	gap: 4px;
	margin-top: 8px;
}

.rig-btn {
	flex: 1;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 8px;
	padding: 0.375rem 0.25rem;
	background: transparent;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.rig-btn:hover {
	border-color: rgba(0, 0, 0, 0.25);
	color: rgba(0, 0, 0, 0.8);
}

.rig-btn--active {
	border-color: rgba(0, 0, 0, 0.8);
	color: #000;
}

/* ── back finish ── */
.finish-grid {
	display: flex;
	gap: 4px;
	margin-bottom: 4px;
}

.finish-btn {
	flex: 1;
	border: 1px solid rgba(0, 0, 0, 0.1);
	border-radius: 8px;
	padding: 0.375rem 0.25rem;
	background: transparent;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	cursor: pointer;
	transition: color 0.15s, border-color 0.15s;
}

.finish-btn:hover {
	border-color: rgba(0, 0, 0, 0.25);
	color: rgba(0, 0, 0, 0.8);
}

.finish-btn--active {
	border-color: rgba(0, 0, 0, 0.8);
	color: #000;
}

/* ── slider ── */
.slider-row {
	display: flex;
	height: 28px;
	align-items: center;
	gap: 8px;
}

.slider-label {
	flex-shrink: 0;
	width: 56px;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
}

.slider-input {
	height: 4px;
	flex: 1;
	cursor: pointer;
	appearance: none;
	border-radius: 9999px;
	background: rgba(0, 0, 0, 0.1);
}

.slider-input::-webkit-slider-thumb {
	appearance: none;
	width: 12px;
	height: 12px;
	border-radius: 50%;
	background: #000;
	border: 2px solid #fff;
	box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15);
}

.slider-input::-moz-range-thumb {
	width: 12px;
	height: 12px;
	border-radius: 50%;
	background: #000;
	border: 2px solid #fff;
	box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15);
}

.slider-value {
	flex-shrink: 0;
	width: 40px;
	text-align: right;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 10px;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.4);
}

/* ── color row ── */
.color-row {
	display: flex;
	height: 32px;
	cursor: pointer;
	align-items: center;
	justify-content: space-between;
}

.color-label {
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
}

.color-controls {
	display: flex;
	align-items: center;
	gap: 8px;
}

.color-hex {
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 10px;
	text-transform: uppercase;
	letter-spacing: -0.01em;
	color: rgba(0, 0, 0, 0.35);
}

.swatch {
	position: relative;
	height: 20px;
	width: 20px;
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.15);
}

.swatch-input {
	position: absolute;
	inset: 0;
	height: 100%;
	width: 100%;
	cursor: pointer;
	opacity: 0;
}

.select {
	border-radius: 6px;
	border: 1px solid rgba(0, 0, 0, 0.15);
	padding: 2px 8px;
	font-size: 11px;
	font-weight: 500;
	text-transform: capitalize;
	color: rgba(0, 0, 0, 0.7);
	background: #fff;
	outline: none;
}

.select:hover {
	border-color: rgba(0, 0, 0, 0.3);
}

/* ── shape disclosure ── */
.shape {
	margin-top: 2px;
}

.shape-summary {
	display: flex;
	cursor: pointer;
	list-style: none;
	align-items: center;
	gap: 4px;
	padding: 4px 0;
	font-size: 10px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.35);
}

.shape-summary::-webkit-details-marker {
	display: none;
}

.shape[open] .chevron {
	transform: rotate(90deg);
}

.reset-link {
	margin-left: auto;
	border: none;
	background: transparent;
	padding: 2px 4px;
	font-size: 10px;
	color: rgba(0, 0, 0, 0.3);
	cursor: pointer;
}

.reset-link:hover {
	color: rgba(0, 0, 0, 0.7);
}

.shape-body {
	padding-left: 8px;
}

/* ── footer ── */
.footer {
	display: flex;
	align-items: center;
	justify-content: space-between;
	border-top: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.625rem 0.875rem;
}

.footer-name {
	font-size: 10px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.35);
}

.text-btn {
	border: none;
	background: transparent;
	font-size: 11px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.55);
	cursor: pointer;
	transition: color 0.15s;
}

.text-btn:hover {
	color: #000;
}

.mini-label {
	font-size: 9px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.18em;
	color: rgba(0, 0, 0, 0.35);
}
</style>
