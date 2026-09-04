/**
 * WYSIWYG export resolve — make an offscreen render match the live canvas.
 *
 * Ported faithfully from the original's three-color-resolve.ts. Why this exists:
 * the live view runs NoToneMapping with sRGB output. The export path renders the
 * scene to a plain WebGLRenderTarget, which in three r152+ is hard-wired to output
 * LinearSRGBColorSpace with NoToneMapping — so read-back pixels are raw linear
 * light (everything ~2.2 gamma darker than the screen). That is the "exports look
 * significantly darker" bug.
 *
 * The fix is a single fullscreen resolve pass that samples the linear scene target
 * and reproduces the live output exactly: the sRGB OETF. We write the already-
 * encoded bytes from a raw ShaderMaterial (three does not append its
 * colorspace_fragment to raw shaders, so our output is passed through untouched)
 * into a byte target, then read those bytes back — so the exported PNG is
 * pixel-faithful to what the user composed on screen.
 */

import * as THREE from 'three';

const RESOLVE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
	vUv = uv;
	gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const RESOLVE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;

// IEC 61966-2-1 linear → sRGB, matching three's getLinearToSRGB output encode.
vec3 linearToSRGB(vec3 c) {
	vec3 lo = c * 12.92;
	vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
	return mix(hi, lo, vec3(lessThanEqual(c, vec3(0.0031308))));
}

void main() {
	vec4 src = texture2D(tDiffuse, vUv);
	// Straight linear → sRGB encode. No vignette: a product plate wants a clean,
	// uniform field, so the live output carries no darkening and neither does export.
	vec3 color = linearToSRGB(src.rgb);
	gl_FragColor = vec4(color, src.a);
}
`;

export class ColorResolvePass {
	private readonly scene = new THREE.Scene();
	private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
	private readonly material: THREE.ShaderMaterial;
	private readonly quad: THREE.Mesh;
	private outRT: THREE.WebGLRenderTarget | null = null;

	constructor() {
		this.material = new THREE.ShaderMaterial({
			vertexShader: RESOLVE_VERT,
			fragmentShader: RESOLVE_FRAG,
			uniforms: {
				tDiffuse: { value: null },
			},
			depthTest: false,
			depthWrite: false,
		});
		this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
		this.quad.frustumCulled = false;
		this.scene.add(this.quad);
	}

	/**
	 * Resolve a linear-light source target into sRGB-encoded RGBA bytes that match
	 * the live output. Fills and returns `buffer` (allocated by the caller so clip
	 * renders can reuse one allocation across every frame).
	 */
	resolve(
		renderer: THREE.WebGLRenderer,
		source: THREE.WebGLRenderTarget,
		width: number,
		height: number,
		buffer: Uint8Array | Uint8ClampedArray,
	): Uint8Array | Uint8ClampedArray {
		if (!this.outRT || this.outRT.width !== width || this.outRT.height !== height) {
			this.outRT?.dispose();
			this.outRT = new THREE.WebGLRenderTarget(width, height, {
				type: THREE.UnsignedByteType,
				format: THREE.RGBAFormat,
				minFilter: THREE.LinearFilter,
				magFilter: THREE.LinearFilter,
			});
		}
		this.material.uniforms.tDiffuse.value = source.texture;
		const prev = renderer.getRenderTarget();
		renderer.setRenderTarget(this.outRT);
		renderer.render(this.scene, this.camera);
		renderer.readRenderTargetPixels(this.outRT, 0, 0, width, height, buffer);
		renderer.setRenderTarget(prev);
		return buffer;
	}

	dispose() {
		this.outRT?.dispose();
		this.outRT = null;
		this.quad.geometry.dispose();
		this.material.dispose();
	}
}
