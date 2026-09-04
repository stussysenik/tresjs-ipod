<script setup lang="ts">
/**
 * IpodModel — the machined iPod Classic assembly.
 *
 * Ported faithfully from the original's three-d-ipod.tsx IpodModel/ClickWheel3D/
 * IpodBack/IpodPorts. Renders the datum-referenced mechanical form: steel back
 * shell, anodized aluminum face (with screen aperture + wheel bore cut through),
 * click-wheel, polished steel back with CNC engraving, and chassis-edge ports.
 *
 * Geometry is built as pure three.js objects (computed) and injected via
 * <primitive> — ExtrudeGeometry from a Shape can't be declared inline in TresJS.
 * The Technical-Flat ("Lights Off") material swap is driven by the `flat` prop.
 */
import { computed } from 'vue';
import * as THREE from 'three';
import { deriveIpod3DDimensions } from '~/lib/dimensions';
import {
	buildBodyGeometry,
	buildFaceGeometry,
	buildScreenPlaneGeometry,
	zLayers,
	MECHANICAL,
	makeStadiumShape,
	type ZLayers,
} from '~/lib/geometry';
import { createBrushedMetalTexture, createBackEngravingTexture } from '~/lib/materials';
import { STEEL_ROUGHNESS_FLOOR } from '~/lib/owned-finish';
import type { IpodClassicPresetDefinition } from '~/lib/presets';

const props = defineProps<{
	preset: IpodClassicPresetDefinition;
	skinColor: string;
	ringColor?: string;
	centerColor?: string;
	backColor?: string;
	edgeColor?: string;
	bezelColor?: string;
	capacityLabel?: string;
	/** "Lights Off / Technical": flat, unlit, deterministic CAD view. */
	flat?: boolean;
	showPorts?: boolean;
	backRoughness?: number;
}>();

const backColor = computed(() => props.backColor ?? '#cfd3d7');
const edgeColor = computed(() => props.edgeColor ?? backColor.value);
const bezelColor = computed(() => props.bezelColor ?? '#0a0a0a');
const backRoughness = computed(() => props.backRoughness ?? STEEL_ROUGHNESS_FLOOR);

const dims = computed(() => deriveIpod3DDimensions(props.preset));
const z = computed<ZLayers>(() => zLayers(dims.value.depth));

// ── Geometry (pure three.js, injected via <primitive>) ──────────────────────────────
const bodyGeo = computed(() => buildBodyGeometry(dims.value));
const faceGeo = computed(() => buildFaceGeometry(dims.value));
const screenPlaneGeo = computed(() => buildScreenPlaneGeometry(dims.value));
const brushedTexture = computed(() => createBrushedMetalTexture());
const engraving = computed(() => createBackEngravingTexture(props.capacityLabel ?? '120GB'));

// Port geometries
const holdGeo = computed(
	() => new THREE.ShapeGeometry(makeStadiumShape(dims.value.ports.hold.length, dims.value.ports.hold.width), 24),
);
const dockGeo = computed(
	() => new THREE.ShapeGeometry(makeStadiumShape(dims.value.ports.dock.length, dims.value.ports.dock.width), 24),
);
const sliderLength = computed(() => dims.value.ports.hold.length * 0.42);
const sliderGeo = computed(
	() => new THREE.ShapeGeometry(makeStadiumShape(sliderLength.value, dims.value.ports.hold.width * 0.72), 24),
);
const sliderX = computed(() => -(dims.value.ports.hold.length - sliderLength.value) / 2);

// Wheel colors
const ringPlastic = computed(() => new THREE.Color(props.ringColor ?? '#8a8d91'));
const centerPlastic = computed(() => new THREE.Color(props.centerColor ?? '#c9cdd1'));

const wallOffset = computed(() => dims.value.height / 2 + MECHANICAL.bodyFillet);
const lift = computed(() => MECHANICAL.portRecessLift);
</script>

<template>
  <!-- ── STEEL BACK SHELL (two-material: cap + rolled rim) ─────────────────────── -->
  <TresMesh :geometry="bodyGeo">
    <!-- material-0: back cap -->
    <TresMeshPhysicalMaterial
      v-if="!flat"
      attach="material-0"
      :color="backColor"
      :roughness="backRoughness"
      :clearcoat="1"
      :clearcoatRoughness="0.18"
      :envMapIntensity="0.85"
      :metalness="1"
      :reflectivity="1"
    />
    <TresMeshBasicMaterial
      v-else
      attach="material-0"
      :color="backColor"
      :toneMapped="false"
    />
    <!-- material-1: rolled rim / edge -->
    <TresMeshPhysicalMaterial
      v-if="!flat"
      attach="material-1"
      :color="edgeColor"
      :roughness="backRoughness"
      :clearcoat="1"
      :clearcoatRoughness="0.18"
      :envMapIntensity="0.85"
      :metalness="1"
      :reflectivity="1"
    />
    <TresMeshBasicMaterial
      v-else
      attach="material-1"
      :color="edgeColor"
      :toneMapped="false"
    />
  </TresMesh>

  <!-- ── POLISHED STEEL BACK ENGRAVING ──────────────────────────────────────────── -->
  <TresMesh :position="[0, 0, z.backEngraving]" :rotation="[0, Math.PI, 0]">
    <TresPlaneGeometry :args="[dims.width * 0.84, dims.height * 0.9]" />
    <TresMeshPhysicalMaterial
      v-if="!flat"
      :map="engraving"
      :transparent="true"
      :depthWrite="false"
      :metalness="0.8"
      :roughness="0.12"
      :clearcoat="1"
      :clearcoatRoughness="0.1"
      :envMapIntensity="2.5"
      :toneMapped="false"
    />
    <TresMeshBasicMaterial
      v-else
      :map="engraving"
      :transparent="true"
      :depthWrite="false"
      :toneMapped="false"
    />
  </TresMesh>

  <!-- ── FRONT FACE (anodized aluminum, CNC-machined) ──────────────────────────── -->
  <TresMesh :geometry="faceGeo" :position="[0, 0, dims.depth / 2 - 0.002]">
    <TresMeshPhysicalMaterial
      v-if="!flat"
      :color="skinColor"
      :clearcoat="0.08"
      :clearcoatRoughness="0.55"
      :envMapIntensity="0.18"
      :metalness="0.08"
      :roughness="0.52"
      :roughnessMap="brushedTexture"
    />
    <TresMeshBasicMaterial
      v-else
      :color="skinColor"
      :toneMapped="false"
    />
  </TresMesh>

  <!-- ── SCREEN BEZEL ───────────────────────────────────────────────────────────── -->
  <TresMesh :position="[0, dims.screenCenterY, z.screenBezel]">
    <TresPlaneGeometry :args="[dims.screenW + 0.07, dims.screenH + 0.07]" />
    <TresMeshStandardMaterial :color="bezelColor" :metalness="0.1" :roughness="0.8" />
  </TresMesh>

  <!-- ── LCD BACKLIGHT PLANE (material swapped imperatively during capture) ─────── -->
  <TresMesh :geometry="screenPlaneGeo" :position="[0, dims.screenCenterY, z.screenGlass - 0.006]">
    <TresMeshBasicMaterial :color="'#c8d4c0'" :toneMapped="false" />
  </TresMesh>

  <!-- ── SCREEN GLASS ───────────────────────────────────────────────────────────── -->
  <TresMesh :geometry="screenPlaneGeo" :position="[0, dims.screenCenterY, z.screenGlass]">
    <TresMeshPhysicalMaterial
      :color="'#ffffff'"
      :clearcoat="1"
      :clearcoatRoughness="0.05"
      :transparent="true"
      :opacity="0.12"
      :metalness="0"
      :roughness="0.05"
    />
  </TresMesh>

  <!-- ── CLICK WHEEL ────────────────────────────────────────────────────────────── -->
  <TresGroup :position="[0, dims.wheelCenterY, 0]">
    <!-- Wheel well floor -->
    <TresMesh :position="[0, 0, z.wheelRecess]">
      <TresCircleGeometry :args="[dims.wheelOuterR + 0.02, 96]" />
      <TresMeshStandardMaterial :color="ringPlastic" :metalness="0" :roughness="0.9" />
    </TresMesh>

    <!-- Touch ring -->
    <TresMesh :position="[0, 0, z.wheelSurface]">
      <TresRingGeometry :args="[dims.wheelInnerR, dims.wheelOuterR, 96]" />
      <TresMeshPhysicalMaterial
        v-if="!flat"
        :color="ringPlastic"
        :clearcoat="0.15"
        :clearcoatRoughness="0.7"
        :envMapIntensity="0.16"
        :metalness="0"
        :roughness="0.55"
      />
      <TresMeshBasicMaterial
        v-else
        :color="ringPlastic"
        :toneMapped="false"
      />
    </TresMesh>

    <!-- Select button -->
    <TresMesh :position="[0, 0, z.wheelCenter]">
      <TresCircleGeometry :args="[dims.centerR, 72]" />
      <TresMeshPhysicalMaterial
        v-if="!flat"
        :color="centerPlastic"
        :clearcoat="0.15"
        :clearcoatRoughness="0.62"
        :envMapIntensity="0.16"
        :metalness="0"
        :roughness="0.52"
      />
      <TresMeshBasicMaterial
        v-else
        :color="centerPlastic"
        :toneMapped="false"
      />
    </TresMesh>
  </TresGroup>

  <!-- ── CHASSIS EDGE PORTS ─────────────────────────────────────────────────────── -->
  <TresGroup v-if="showPorts">
    <!-- 3.5mm jack bore — top-left -->
    <TresMesh :position="[dims.ports.jack.centerX, wallOffset + lift, 0]" :rotation="[-Math.PI / 2, 0, 0]">
      <TresCircleGeometry :args="[dims.ports.jack.radius, 48]" />
      <TresMeshStandardMaterial color="#0a0b0c" :metalness="0" :roughness="0.9" />
    </TresMesh>

    <!-- Hold-switch slot — top, right of centre -->
    <TresGroup :position="[dims.ports.hold.centerX, 0, 0]">
      <TresMesh :geometry="holdGeo" :position="[0, wallOffset + lift, 0]" :rotation="[-Math.PI / 2, 0, 0]">
        <TresMeshStandardMaterial color="#0a0b0c" :metalness="0" :roughness="0.9" />
      </TresMesh>
      <TresMesh :geometry="sliderGeo" :position="[sliderX, wallOffset + lift * 1.5, 0]" :rotation="[-Math.PI / 2, 0, 0]">
        <TresMeshStandardMaterial color="#c9cdd1" :metalness="0.6" :roughness="0.45" />
      </TresMesh>
    </TresGroup>

    <!-- 30-pin dock opening — bottom, centred -->
    <TresMesh :geometry="dockGeo" :position="[0, -(wallOffset + lift), 0]" :rotation="[Math.PI / 2, 0, 0]">
      <TresMeshStandardMaterial color="#0a0b0c" :metalness="0" :roughness="0.9" />
    </TresMesh>
  </TresGroup>
</template>
