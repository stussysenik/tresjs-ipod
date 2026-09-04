<script setup lang="ts">
/**
 * CameraRig — lives inside TresCanvas, drives the active camera via useTres.
 *
 * Wraps the useStudioCamera composable so the rig has access to the canvas's
 * camera + renderer. The goal/pose now live in the store's camera slice (the
 * single source of truth on both sides of the canvas boundary), so focus + lock
 * are two-way bound to the store through defineModel and kept in sync by the
 * composable's internal watchers.
 */
import { watch } from 'vue';
import { useStudioCamera } from '~/composables/useStudioCamera';
import type { CameraFocus } from '~/composables/useStudioCamera';

const focus = defineModel<CameraFocus>('focus', { default: 'product' });
const locked = defineModel<boolean>('locked', { default: false });

const { pose, setFocus, resetCamera } = useStudioCamera(focus.value);

// Push model changes into the rig (store sync happens inside the composable).
watch(focus, (f) => setFocus(f));

defineExpose({ pose, setFocus, resetCamera });
</script>

<template>
	<!-- This component renders no scene objects — it only drives the camera. -->
</template>
