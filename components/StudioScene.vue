<script setup lang="ts">
/**
 * StudioScene — the root 3D viewport.
 *
 * Composes the TresCanvas, the custom studio camera rig, the studio lighting
 * (Environment + softbox emissive panels + hard spots), and the IpodModel. Reads
 * finish + studio state from the Pinia store so the renderer is a pure function
 * of workbench state.
 *
 * The DOM overlay system (screen + wheel HTML) is layered on top by the parent,
 * not here — this component owns only the WebGL scene.
 */
import { computed, ref } from 'vue';
import { TresCanvas } from '@tresjs/core';
import { Environment, Lightformer } from '@tresjs/cientos';
import { NoToneMapping } from 'three';
import { useIpodStore } from '~/stores/ipod';
import { deriveOwnedRig } from '~/lib/owned-finish';
import { FLAT_TECHNICAL_RIG } from '~/lib/lighting';
import type { StudioLightingConfig } from '~/lib/lighting';
import type { CameraFocus } from '~/composables/useStudioCamera';
import IpodModel from './IpodModel.vue';
import CameraRig from './CameraRig.vue';
import DomOverlayBridge from './DomOverlayBridge.vue';
import StudioCaptureBridge from './StudioCaptureBridge.vue';
import StudioDevTools from './StudioDevTools.vue';

const store = useIpodStore();

// The active rig: owned-finish reshaping of the base rig for the chosen colors,
// unless we're in technical-flat mode (neutral rig).
const activeRig = computed<StudioLightingConfig>(() => {
	if (store.studio.technicalFlat) return FLAT_TECHNICAL_RIG;
	return deriveOwnedRig(store.studio.lighting, {
		skin: store.presentation.skinColor,
		back: store.presentation.backColor,
		stage: store.presentation.bgColor,
	});
});

const showPorts = computed(() => store.studio.showPorts);
const technicalFlat = computed(() => store.studio.technicalFlat);

const cameraFocus = ref<CameraFocus>('product');
const cameraRig = ref<InstanceType<typeof CameraRig> | null>(null);
</script>

<template>
  <TresCanvas
    shadows
    alpha
    clear-color="#0e0f11"
    window-size
    :tone-mapping="NoToneMapping"
    :preserve-drawing-buffer="true"
  >
    <!-- Custom orbit/dolly rig drives this camera -->
    <TresPerspectiveCamera :position="[4, 3, 14]" :fov="38" :near="0.1" :far="100" />
    <CameraRig ref="cameraRig" v-model:focus="cameraFocus" />

    <!--
      Studio environment — the softbox walls the dyed metal mirrors.

      Faithful to the original: softboxes are drei/cientos <Lightformer>s slotted
      inside <Environment>, so they bake into the env map and show up ONLY as
      reflections in the metal. They are NOT literal in-scene geometry — a real
      front-fill softbox sits between the camera and product, so rendering it as
      an opaque mesh would occlude the device (which is exactly the bug this
      replaces). Baking keeps the reflection behavior without the occlusion.
    -->
    <Suspense>
      <Environment
        v-if="!technicalFlat"
        :preset="activeRig.env.preset"
        :background="false"
        :environment-intensity="activeRig.env.intensity"
        :blur="activeRig.env.blur"
      >
        <Lightformer
          v-for="(box, i) in activeRig.env.softboxes"
          :key="i"
          form="rect"
          :color="box.color"
          :intensity="box.intensity"
          :position="box.position"
          :scale="box.scale"
          :toneMapped="false"
        />
      </Environment>
    </Suspense>

    <!-- Ambient -->
    <TresAmbientLight :color="activeRig.ambient.color" :intensity="activeRig.ambient.intensity" />

    <!-- Hard shaping spots: key / fill / rim -->
    <TresSpotLight
      :color="activeRig.key.color"
      :intensity="activeRig.key.intensity"
      :position="activeRig.key.position"
      :angle="activeRig.key.angle"
      :penumbra="activeRig.key.penumbra"
      :castShadow="activeRig.key.castShadow ?? false"
    />
    <TresSpotLight
      :color="activeRig.fill.color"
      :intensity="activeRig.fill.intensity"
      :position="activeRig.fill.position"
      :angle="activeRig.fill.angle"
      :penumbra="activeRig.fill.penumbra"
    />
    <TresSpotLight
      :color="activeRig.rim.color"
      :intensity="activeRig.rim.intensity"
      :position="activeRig.rim.position"
      :angle="activeRig.rim.angle"
      :penumbra="activeRig.rim.penumbra"
    />

    <!-- Plumbing: carries the TresJS context out to the DOM overlays (screen/wheel). -->
    <DomOverlayBridge />
    <!-- Plumbing: registers the live gl/scene/camera for the capture pipeline. -->
    <StudioCaptureBridge />
    <!-- Dev-only helpers (StatsGl + spatial grid); tree-shaken in prod. -->
    <StudioDevTools />

    <!-- The device -->
    <IpodModel
      :preset="store.preset"
      :skin-color="store.presentation.skinColor"
      :ring-color="store.presentation.ringColor"
      :center-color="store.presentation.centerColor"
      :back-color="store.presentation.backColor"
      :edge-color="store.presentation.edgeColor"
      :bezel-color="store.presentation.bezelColor"
      :capacity-label="`${store.preset.capacityLabel}GB`"
      :flat="technicalFlat"
      :show-ports="showPorts"
    />
  </TresCanvas>
</template>
