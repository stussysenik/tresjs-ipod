<script setup lang="ts">
/**
 * App root — mounts the 3D studio viewport.
 *
 * The studio is the app for now; UI controls (view modes, colors, export) are
 * layered here in later tasks.
 */
import StudioScene from '~/components/StudioScene.vue';
</script>

<template>
  <main class="studio">
    <StudioScene />
  </main>
</template>

<style scoped>
.studio {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>
