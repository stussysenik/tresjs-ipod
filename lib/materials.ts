/**
 * Material + texture factories for the iPod model.
 *
 * Ported faithfully from the original's three-d-ipod.tsx. These build the
 * procedural textures (brushed metal, back engraving) and the LCD backlight
 * shader, plus the meshPhysicalMaterial parameter sets for every machined
 * surface. Pure three.js — no Vue, no framework.
 *
 * The Technical-Flat ("Lights Off") view swaps these for unlit meshBasicMaterial
 * in the renderer; the param sets here are the *metal* path.
 */

import * as THREE from 'three';

// ─── Brushed-metal roughness map ────────────────────────────────────────────────────

/**
 * Directional anodized grain for the aluminium face. Max anisotropy kills the
 * brushed-line shimmer at grazing angles — without it the metal aliases into
 * crawling moiré as the device orbits.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
	const size = 1024;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d')!;

	ctx.fillStyle = '#7c7c7c';
	ctx.fillRect(0, 0, size, size);

	// Directional anodized grain
	for (let i = 0; i < 600; i++) {
		const y = Math.random() * size;
		const alpha = 0.03 + Math.random() * 0.08;
		ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
		ctx.lineWidth = 0.3 + Math.random() * 1.0;
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(size, y + (Math.random() - 0.5) * 24);
		ctx.stroke();
	}

	const texture = new THREE.CanvasTexture(canvas);
	texture.wrapS = THREE.RepeatWrapping;
	texture.wrapT = THREE.RepeatWrapping;
	texture.repeat.set(1.5, 1.5);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 16;
	return texture;
}

// ─── Back-Plate Engraving Texture ─────────────────────────────────────────────────

/**
 * Renders the laser-etched markings of the polished steel back as a transparent
 * canvas decal: a carrot maker's-mark (in place of the Apple logo), the iPod
 * wordmark, capacity, and the personalized attribution. Etched glyphs are drawn
 * with a high-contrast CNC-milled treatment — deep shadows and sharp, shining
 * bevels — to ensure the identity "pops" on the mirror surface.
 */
export function createBackEngravingTexture(capacity: string): THREE.CanvasTexture {
	const w = 1536;
	const h = 2560;
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d')!;
	ctx.clearRect(0, 0, w, h);

	// CNC Tool Mark Pattern — subtle horizontal milling grain to mimic the CNC process
	const pCanvas = document.createElement('canvas');
	pCanvas.width = 4;
	pCanvas.height = 2;
	const pCtx = pCanvas.getContext('2d')!;
	pCtx.fillStyle = 'rgba(0,0,0,0.15)';
	pCtx.fillRect(0, 0, 4, 1);
	const cncPattern = ctx.createPattern(pCanvas, 'repeat')!;

	const etch = (draw: () => void) => {
		// 1. Deep Milled Shadow — pure black for maximum contrast
		ctx.save();
		ctx.fillStyle = 'rgba(0,0,0,0.92)';
		draw();
		ctx.restore();

		// 2. CNC Tooling Pass — subtle horizontal grain inside the milling pocket
		ctx.save();
		ctx.fillStyle = cncPattern;
		draw();
		ctx.restore();

		// 3. Shining CNC Bevel — sharp, high-intensity white to catch the environment
		ctx.save();
		ctx.translate(0, -1.8);
		ctx.fillStyle = 'rgba(255,255,255,0.72)';
		draw();
		ctx.restore();
	};

	ctx.textAlign = 'center';

	const cx = w / 2;
	const logoY = h * 0.27;
	const s = 130;
	const carrot = () => {
		const topY = logoY;
		const tipY = logoY + s * 1.12;
		const halfW = s * 0.34;
		ctx.beginPath();
		ctx.moveTo(cx - halfW, topY);
		ctx.bezierCurveTo(
			cx - halfW * 0.92,
			topY + s * 0.42,
			cx - halfW * 0.32,
			topY + s * 0.82,
			cx,
			tipY,
		);
		ctx.bezierCurveTo(
			cx + halfW * 0.32,
			topY + s * 0.82,
			cx + halfW * 0.92,
			topY + s * 0.42,
			cx + halfW,
			topY,
		);
		ctx.quadraticCurveTo(cx, topY - s * 0.2, cx - halfW, topY);
		ctx.closePath();
		ctx.fill();
		const blade = (angleDeg: number, len: number, baseHalf: number) => {
			const a = (angleDeg * Math.PI) / 180;
			const tipX = cx + Math.sin(a) * len;
			const tipDY = Math.cos(a) * len;
			const midX = cx + Math.sin(a) * len * 0.5;
			const midY = topY - Math.cos(a) * len * 0.5;
			ctx.beginPath();
			ctx.moveTo(cx - baseHalf, topY);
			ctx.quadraticCurveTo(midX - baseHalf, midY, tipX, topY - tipDY);
			ctx.quadraticCurveTo(midX + baseHalf, midY, cx + baseHalf, topY);
			ctx.closePath();
			ctx.fill();
		};
		blade(-36, s * 0.5, s * 0.085);
		blade(-18, s * 0.64, s * 0.092);
		blade(0, s * 0.74, s * 0.098);
		blade(18, s * 0.64, s * 0.092);
		blade(36, s * 0.5, s * 0.085);
	};
	etch(carrot);

	const sansDisplay =
		"-apple-system, 'SF Pro Display', 'Helvetica Neue', Helvetica, Arial, sans-serif";
	const sansText =
		"-apple-system, 'SF Pro Text', 'Helvetica Neue', Helvetica, Arial, sans-serif";

	// iPod wordmark
	etch(() => {
		ctx.font = `600 176px ${sansDisplay}`;
		ctx.letterSpacing = '-5px';
		ctx.fillText('iPod', cx, h * 0.435);
		ctx.letterSpacing = '0px';
	});

	// Designer attribution
	etch(() => {
		ctx.font = `600 52px ${sansText}`;
		ctx.letterSpacing = '1.2px';
		ctx.fillText('DESIGNED BY STÜSSY SENIK', cx, h * 0.505);
		ctx.letterSpacing = '0px';
	});

	// Capacity
	etch(() => {
		ctx.font = `500 46px ${sansText}`;
		ctx.letterSpacing = '0.8px';
		ctx.fillText(capacity, cx, h * 0.555);
		ctx.letterSpacing = '0px';
	});

	// Regulatory fine print
	const fineLines = [
		'Manufactured in Czech Republic · Model No. A1238',
		'EMC No. 2151 · IC: 579C-A1238',
		`⎓ Rated 5–30V · Capacity ${capacity} · © 2026 Stüssy Senik`,
	];
	etch(() => {
		ctx.font = `600 36px ${sansText}`;
		ctx.letterSpacing = '0.6px';
		const baseY = h * 0.87;
		fineLines.forEach((line, i) => {
			ctx.fillText(line, cx, baseY + i * 50);
		});
		ctx.letterSpacing = '0px';
	});

	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 16;
	return texture;
}

// ─── LCD Screen Shader ───────────────────────────────────────────────────────────

export interface LcdShaderUniforms {
	time: { value: number };
	color: { value: THREE.Color };
	brightness: { value: number };
}

/**
 * The live LCD backlight shader — a soft green vignette with a faint scrolling
 * scanline. The renderer drives `time` each frame; during capture this material
 * is swapped for a baked screen texture.
 */
export function createLcdShader(): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		uniforms: {
			time: { value: 0 },
			color: { value: new THREE.Color('#c8d4c0') },
			brightness: { value: 0.78 },
		},
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
			}`,
		fragmentShader: /* glsl */ `
			uniform float time;
			uniform vec3 color;
			uniform float brightness;
			varying vec2 vUv;
			void main() {
				vec2 center = vUv - 0.5;
				float dist = length(center) / 0.7;
				float vignette = 1.0 - smoothstep(0.35, 0.82, dist) * 0.65;
				float scanline = sin(vUv.y * 320.0 + time * 2.0) * 0.015 + 0.985;
				vec3 lit = color * vignette * scanline * brightness;
				gl_FragColor = vec4(lit, 1.0);
			}`,
		transparent: false,
	});
}

// ─── Material parameter sets ─────────────────────────────────────────────────────────
// These are the *metal* path params. The Technical-Flat view swaps to unlit
// meshBasicMaterial in the renderer; these objects are ignored in that case.

/** Anodized aluminium face — a dyed dielectric wearing a thin clearcoat. */
export interface FaceMaterialParams {
	color: THREE.ColorRepresentation;
	roughnessMap: THREE.Texture | null;
	roughness?: number;
}

export function createFaceMaterialParams(
	color: THREE.ColorRepresentation,
	roughnessMap: THREE.Texture | null,
): FaceMaterialParams {
	return {
		color,
		roughnessMap,
		roughness: 0.52,
	};
}

/** Polished stainless steel back — near-mirror, clearcoat wet polish. */
export interface SteelMaterialParams {
	color: THREE.ColorRepresentation;
	roughness: number;
}

export function createSteelMaterialParams(
	color: THREE.ColorRepresentation,
	roughness: number,
): SteelMaterialParams {
	return { color, roughness };
}

/** Click-wheel ring — smoother than the face so it reads as the slicker part. */
export interface WheelMaterialParams {
	color: THREE.ColorRepresentation;
	roughness?: number;
}

export function createWheelMaterialParams(
	color: THREE.ColorRepresentation,
): WheelMaterialParams {
	return { color, roughness: 0.4 };
}
