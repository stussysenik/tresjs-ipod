<script setup lang="ts">
/**
 * StudioDevTools — in-canvas 3D dev helpers.
 *
 * StatsGl (FPS / frame-time / GPU memory) and a faint spatial Grid. Both are
 * gated behind import.meta.dev so they render only during development and are
 * tree-shaken out of production builds — the polished demo view stays clean.
 */
import { StatsGl, Grid } from '@tresjs/cientos';

const isDev = import.meta.dev;
</script>

<template>
	<StatsGl v-if="isDev" :minimal="false" />
	<Grid
		v-if="isDev"
		:args="[24, 24]"
		:cell-size="0.25"
		:cell-thickness="0.6"
		:section-size="2"
		:section-thickness="1"
		:fade-distance="22"
		:fade-strength="1.4"
		cell-color="#3b4046"
		section-color="#6b7280"
	/>
</template>
