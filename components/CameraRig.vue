<script setup lang="ts">
/**
 * CameraRig — lives inside TresCanvas, drives the active camera via useTres.
 *
 * Wraps the useStudioCamera composable so the rig has access to the canvas's
 * camera + renderer. Exposes focus/locked/pose to the parent via defineModel-ish
 * props and emits focus changes for the UI.
 */
import { watch } from 'vue';
import { useStudioCamera } from '~/composables/useStudioCamera';
import type { CameraFocus } from '~/composables/useStudioCamera';

const focus = defineModel<CameraFocus>('focus', { default: 'product' });
const locked = defineModel<boolean>('locked', { default: false });

const { pose, setFocus, resetCamera } = useStudioCamera(
	focus.value,
	locked.value,
);

// Sync prop changes into the rig.
watch(focus, (f) => setFocus(f));
watch(locked, (l) => { /* rig reads lockedRef internally via model */ });

defineExpose({ pose, setFocus, resetCamera });
</script>

<template>
  <!-- This component renders no scene objects — it only drives the camera. -->
</template>
