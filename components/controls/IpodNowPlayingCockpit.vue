<script setup lang="ts">
/**
 * IpodNowPlayingCockpit — edit the track baked into every export (title, artist,
 * album, cover, rating, track number, start/end time).
 *
 * Faithful to the original's now-playing cockpit. One white card, a single hairline,
 * black type, thin rows. Writes the SAME store actions the 2D workbench uses, so
 * the 3D screen and the authoring surface stay one source of truth.
 */
import { computed } from 'vue';
import { useIpodStore } from '~/stores/ipod';
import CockpitHeader from './CockpitHeader.vue';

const props = defineProps<{ index: number }>();

const store = useIpodStore();

const meta = computed(() => store.metadata);

function patch(patch: Parameters<typeof store.setMetadata>[0]) {
	store.setMetadata(patch);
}

// Start clamps to ≤ duration; End clamps to ≥ start so remaining time stays valid.
const start = computed({
	get: () => meta.value.currentTime,
	set: (secs: number) => patch({ currentTime: Math.min(secs, meta.value.duration) }),
});
const end = computed({
	get: () => meta.value.duration,
	set: (secs: number) => patch({ duration: Math.max(secs, meta.value.currentTime) }),
});
</script>

<template>
	<div class="cockpit">
		<CockpitHeader :index="props.index" title="Now Playing" />

		<!-- Cover + title/artist/album -->
		<div class="cover-row">
			<div class="cover">
				<img
					v-if="meta.artwork"
					:src="meta.artwork"
					alt="Album artwork"
					class="cover-img"
				/>
			</div>
			<div class="fields">
				<Field :model-value="meta.title" placeholder="Song title" bold @update:model-value="patch({ title: $event })" />
				<Field :model-value="meta.artist" placeholder="Artist" @update:model-value="patch({ artist: $event })" />
				<Field :model-value="meta.album" placeholder="Album" @update:model-value="patch({ album: $event })" />
			</div>
		</div>

		<!-- Rating + track number -->
		<div class="rating-row">
			<div class="rating-group">
				<Label>Rating</Label>
				<StarRating :rating="meta.rating" @update:rating="patch({ rating: $event })" />
			</div>
			<div class="track-group">
				<Label>Track</Label>
				<TrackNumber
					:track-number="meta.trackNumber"
					:total-tracks="meta.totalTracks"
					@update:track-number="patch({ trackNumber: $event })"
					@update:total-tracks="patch({ totalTracks: $event })"
				/>
			</div>
		</div>

		<!-- Start + End -->
		<div class="time-row">
			<div class="time-group">
				<Label>Start</Label>
				<TimeField v-model="start" />
			</div>
			<div class="time-group">
				<Label>End</Label>
				<TimeField v-model="end" />
			</div>
		</div>
	</div>
</template>

<script lang="ts">
// ─── Inline primitives (faithful to the original's nowplaying cockpit) ─────────
import { defineComponent, h, ref, watch } from 'vue';

/** One hairline text field — black type, no chrome, focus ring only. */
const Field = defineComponent({
	props: { modelValue: { type: String, required: true }, placeholder: { type: String, default: '' }, bold: { type: Boolean, default: false } },
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		return () =>
			h('input', {
				type: 'text',
				value: props.modelValue,
				placeholder: props.placeholder,
				class: ['field', props.bold ? 'field--bold' : ''],
				onInput: (e: Event) => emit('update:modelValue', (e.target as HTMLInputElement).value),
			});
	},
});

/** mm:ss time input — commits on blur/Enter, reverts on invalid. */
const TimeField = defineComponent({
	props: { modelValue: { type: Number, required: true } },
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		const formatTime = (total: number) => {
			const s = Math.max(0, Math.floor(total));
			return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
		};
		const parseTime = (raw: string): number | null => {
			const t = raw.trim();
			if (!t) return null;
			if (t.includes(':')) {
				const [m, s] = t.split(':');
				const mins = Number(m);
				const secs = Number(s);
				if (!Number.isFinite(mins) || !Number.isFinite(secs) || secs >= 60 || secs < 0) return null;
				return Math.max(0, Math.round(mins * 60 + secs));
			}
			const bare = Number(t);
			return Number.isFinite(bare) ? Math.max(0, Math.round(bare)) : null;
		};
		const draft = ref(formatTime(props.modelValue));
		watch(
			() => props.modelValue,
			(v) => (draft.value = formatTime(v)),
		);
		const commit = (raw: string) => {
			const parsed = parseTime(raw);
			if (parsed === null) {
				draft.value = formatTime(props.modelValue);
				return;
			}
			emit('update:modelValue', parsed);
			draft.value = formatTime(parsed);
		};
		return () =>
			h('input', {
				type: 'text',
				inputMode: 'numeric',
				value: draft.value,
				class: 'time-field',
				onInput: (e: Event) => (draft.value = (e.target as HTMLInputElement).value),
				onBlur: (e: Event) => commit((e.target as HTMLInputElement).value),
				onKeydown: (e: KeyboardEvent) => {
					if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
					if (e.key === 'Escape') {
						draft.value = formatTime(props.modelValue);
						(e.currentTarget as HTMLInputElement).blur();
					}
				},
			});
	},
});

/** Five-star rating — click a star to set the rating. */
const StarRating = defineComponent({
	props: { rating: { type: Number, required: true } },
	emits: ['update:rating'],
	setup(props, { emit }) {
		const hover = ref(0);
		const display = computed(() => hover.value || props.rating);
		return () =>
			h(
				'span',
				{ class: 'stars', role: 'radiogroup', 'aria-label': 'Rating' },
				[1, 2, 3, 4, 5].map((n) =>
					h(
						'button',
						{
							type: 'button',
							class: ['star', n <= display.value ? 'star--on' : ''],
							'aria-label': `${n} star${n > 1 ? 's' : ''}`,
							'aria-checked': props.rating === n,
							role: 'radio',
							onClick: () => emit('update:rating', n),
							onMouseenter: () => (hover.value = n),
							onMouseleave: () => (hover.value = 0),
						},
						'★',
					),
				),
			);
	},
});

/** "n / total" track number — each number is its own editable field. */
const TrackNumber = defineComponent({
	props: { trackNumber: { type: Number, required: true }, totalTracks: { type: Number, required: true } },
	emits: ['update:trackNumber', 'update:totalTracks'],
	setup(props, { emit }) {
		const parse = (raw: string): number | null => {
			const n = Number(raw.trim());
			return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
		};
		const commitWhich = (which: 'track' | 'total', raw: string, fallback: number) => {
			const parsed = parse(raw);
			if (parsed === null) return false;
			if (which === 'track') emit('update:trackNumber', parsed);
			else emit('update:totalTracks', parsed);
			return true;
		};
		return () =>
			h('span', { class: 'track-num' }, [
				h('input', {
					type: 'text',
					inputMode: 'numeric',
					value: String(props.trackNumber),
					class: 'track-field',
					'aria-label': 'Track number',
					onBlur: (e: Event) => {
						const ok = commitWhich('track', (e.target as HTMLInputElement).value, props.trackNumber);
						if (!ok) (e.target as HTMLInputElement).value = String(props.trackNumber);
					},
					onKeydown: (e: KeyboardEvent) => {
						if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
					},
				}),
				h('span', { class: 'track-sep' }, '/'),
				h('input', {
					type: 'text',
					inputMode: 'numeric',
					value: String(props.totalTracks),
					class: 'track-field',
					'aria-label': 'Total tracks',
					onBlur: (e: Event) => {
						const ok = commitWhich('total', (e.target as HTMLInputElement).value, props.totalTracks);
						if (!ok) (e.target as HTMLInputElement).value = String(props.totalTracks);
					},
					onKeydown: (e: KeyboardEvent) => {
						if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur();
					},
				}),
			]);
	},
});

const Label = defineComponent({
	setup(_, { slots }) {
		return () => h('span', { class: 'mini-label' }, slots.default?.());
	},
});
</script>

<style scoped>
.cockpit {
	pointer-events: auto;
	width: 100%;
	user-select: none;
	border-radius: 16px;
	border: 1px solid rgba(0, 0, 0, 0.09);
	background: rgba(255, 255, 255, 0.95);
	backdrop-filter: blur(8px);
}

.cover-row {
	display: flex;
	gap: 12px;
	border-bottom: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.75rem 1rem 1rem;
}

.cover {
	height: 68px;
	width: 68px;
	flex-shrink: 0;
	overflow: hidden;
	border-radius: 8px;
	border: 1px solid rgba(0, 0, 0, 0.1);
	background: rgba(0, 0, 0, 0.04);
}

.cover-img {
	height: 100%;
	width: 100%;
	object-fit: cover;
}

.fields {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
	flex: 1;
}

.rating-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	border-bottom: 1px solid rgba(0, 0, 0, 0.06);
	padding: 0.875rem 1rem;
}

.rating-group {
	display: flex;
	align-items: center;
	gap: 10px;
}

.track-group {
	display: flex;
	align-items: center;
	gap: 10px;
}

.time-row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 0.875rem 1rem;
}

.time-group {
	display: flex;
	align-items: center;
	gap: 10px;
}

.mini-label {
	font-size: 9px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.18em;
	color: rgba(0, 0, 0, 0.35);
}

/* ── field ── */
:deep(.field) {
	width: 100%;
	border: 1px solid transparent;
	border-radius: 8px;
	background: rgba(0, 0, 0, 0.03);
	padding: 0.5rem 0.625rem;
	font-size: 13px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.8);
	outline: none;
	transition: color 0.15s, border-color 0.15s, background-color 0.15s;
}

:deep(.field::placeholder) {
	color: rgba(0, 0, 0, 0.25);
}

:deep(.field:hover) {
	border-color: rgba(0, 0, 0, 0.1);
}

:deep(.field:focus) {
	border-color: rgba(0, 0, 0, 0.2);
	background: #fff;
}

:deep(.field--bold) {
	font-weight: 600;
}

/* ── time field ── */
:deep(.time-field) {
	width: 64px;
	border: 1px solid transparent;
	border-radius: 8px;
	background: rgba(0, 0, 0, 0.03);
	padding: 0.5rem;
	text-align: center;
	font-family: 'SF Mono', 'JetBrains Mono', ui-monospace, 'Menlo', monospace;
	font-size: 13px;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.7);
	outline: none;
	transition: color 0.15s, border-color 0.15s, background-color 0.15s;
}

:deep(.time-field:hover) {
	border-color: rgba(0, 0, 0, 0.1);
}

:deep(.time-field:focus) {
	border-color: rgba(0, 0, 0, 0.2);
	background: #fff;
}

/* ── stars ── */
.stars {
	display: inline-flex;
	gap: 2px;
}

.star {
	border: none;
	background: transparent;
	font-size: 18px;
	line-height: 1;
	color: rgba(0, 0, 0, 0.15);
	cursor: pointer;
	transition: color 0.1s, transform 0.1s;
	padding: 0 1px;
}

.star:hover {
	transform: scale(1.15);
}

.star--on {
	color: #000;
}

/* ── track number ── */
.track-num {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	font-size: 13px;
	font-weight: 500;
	color: rgba(0, 0, 0, 0.7);
}

.track-field {
	width: 26px;
	border: none;
	background: transparent;
	text-align: center;
	font-size: 13px;
	font-weight: 500;
	font-variant-numeric: tabular-nums;
	color: rgba(0, 0, 0, 0.7);
	outline: none;
}

.track-field:focus {
	border-radius: 6px;
	background: rgba(0, 0, 0, 0.04);
}

.track-sep {
	color: rgba(0, 0, 0, 0.25);
}
</style>
