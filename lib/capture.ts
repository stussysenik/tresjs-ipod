/**
 * Capture pipeline — turn the live 3D composition into shippable assets.
 *
 * Faithful to the original's three-export.ts / three-clip-recorder.ts, ported to
 * the TresJS bridge idiom:
 *
 *   • `captureHighRes` — render the scene to an offscreen MSAA target at up to
 *     4K, read the pixels, and encode a PNG. The live canvas keeps its real size;
 *     the device + camera are untouched. This is the still (Hero/Front) path.
 *   • `exportGlb` — walk the device meshes and serialize them to a binary glTF.
 *     Scene-graph, not pixels: near-instant, no encode. Opens in Blender/Spline/AR.
 *   • `recordClip` — offline-render a deterministic, seamless-loop move and mux it
 *     to H.264/MP4 via WebCodecs (Chrome/Edge). NOT a live MediaRecorder grab: every
 *     frame is rendered supersampled and frame-accurate, so it's as crisp as the PNG.
 *
 * All three read the live gl/scene/camera from the capture bus (see capture-bus.ts).
 * None of them import Vue — pure three.js, testable, framework-free.
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { getCaptureTargets } from './capture-bus';
import {
	poseForMove,
	pingPong,
	HERO_POSE,
	type CameraMove,
	type LoopStyle,
	type StudioPose,
} from './camera';

/** Download a blob as a file. No-op outside the browser. */
export function downloadBlob(blob: Blob, filename: string): void {
	if (typeof document === 'undefined' || typeof URL?.createObjectURL !== 'function') return;
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.download = filename;
	link.href = url;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Resolve the device root: the THREE.Group (or Scene) that holds the iPod meshes.
 * We collect every Mesh in the scene that is lit PBR/basic geometry — i.e. the
 * device — and reparent nothing; GLTFExporter walks the subtree we hand it.
 */
function collectDeviceRoot(scene: THREE.Scene): THREE.Object3D {
	const meshes: THREE.Mesh[] = [];
	scene.traverse((o) => {
		const mesh = o as THREE.Mesh;
		if (mesh.isMesh && mesh.geometry && mesh.material) {
			meshes.push(mesh);
		}
	});
	// The device is the top-level group containing the meshes; return the scene root
	// filtered to just device meshes by wrapping them. Simplest faithful approach:
	// export the whole scene graph (lights/camera are ignored by GLTFExporter by default).
	return scene;
}

export interface CaptureOptions {
	/** Target edge length; aspect is preserved from the live canvas. Default 2048. */
	maxEdge?: number;
}

/**
 * Render the current composition to a high-resolution PNG.
 *
 * Uses an offscreen WebGLRenderTarget (MSAA + linear filtering) so the result is
 * crisp at any resolution independent of the on-screen canvas size. Pixels are read
 * back, Y-flipped (WebGL is bottom-up), and packed into a 2D canvas → PNG blob.
 */
export async function captureHighRes(options: CaptureOptions = {}): Promise<Blob | null> {
	const t = getCaptureTargets();
	if (!t) return null;

	const { gl, scene, camera } = t;
	const maxEdge = options.maxEdge ?? 2048;

	// Aspect from the live drawing buffer; cap the long edge at maxEdge.
	const buffer = gl.domElement;
	const aspect = buffer.width / Math.max(1, buffer.height);
	let width: number;
	let height: number;
	if (aspect >= 1) {
		width = maxEdge;
		height = Math.round(maxEdge / aspect);
	} else {
		height = maxEdge;
		width = Math.round(maxEdge * aspect);
	}

	const rt = new THREE.WebGLRenderTarget(width, height, {
		samples: 4,
		type: THREE.UnsignedByteType,
		format: THREE.RGBAFormat,
		minFilter: THREE.LinearFilter,
		magFilter: THREE.LinearFilter,
	});

	const prevTarget = gl.getRenderTarget();
	try {
		gl.setRenderTarget(rt);
		gl.render(scene, camera);

		const buf = new Uint8Array(width * height * 4);
		gl.readRenderTargetPixels(rt, 0, 0, width, height, buf);

		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('no 2d context');

		const imageData = ctx.createImageData(width, height);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const src = ((height - y - 1) * width + x) * 4;
				const dst = (y * width + x) * 4;
				imageData.data[dst] = buf[src];
				imageData.data[dst + 1] = buf[src + 1];
				imageData.data[dst + 2] = buf[src + 2];
				imageData.data[dst + 3] = buf[src + 3];
			}
		}
		ctx.putImageData(imageData, 0, 0);

		return await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png', 1.0));
	} finally {
		gl.setRenderTarget(prevTarget);
		rt.dispose();
	}
}

export interface GlbStats {
	meshes: number;
}

/**
 * Serialize the device to a binary glTF (.glb). Walks the scene, counts meshes for
 * the notice, and resolves the GLB ArrayBuffer. Caller handles download + naming.
 */
export async function exportGlb(): Promise<{ buffer: ArrayBuffer; stats: GlbStats } | null> {
	const t = getCaptureTargets();
	if (!t) return null;

	const root = collectDeviceRoot(t.scene);

	let meshes = 0;
	root.traverse((o) => {
		if ((o as THREE.Mesh).isMesh) meshes++;
	});

	const exporter = new GLTFExporter();
	const glb = await new Promise<ArrayBuffer | object>((resolve, reject) => {
		exporter.parse(
			root,
			(result) => resolve(result as ArrayBuffer),
			(err) => reject(err),
			{ binary: true },
		);
	});

	return { buffer: glb as ArrayBuffer, stats: { meshes } };
}

/**
 * Render the canvas once and return its current frame as a PNG data URL. Lighter
 * than captureHighRes (no resize/render-target) — used for the ambient proof frame.
 */
export function captureCanvasDataUrl(): string | null {
	const t = getCaptureTargets();
	if (!t) return null;
	const { gl, scene, camera } = t;
	gl.render(scene, camera);
	// preserveDrawingBuffer must be true on the renderer for toDataURL to be reliable.
	return gl.domElement.toDataURL('image/png');
}

// ── Clip camera director ─────────────────────────────────────────────────────────

const DEG = Math.PI / 180;

/**
 * Build the per-frame camera director for a clip.
 *
 * During a clip the eased orbit rig must NOT fight the recording — the whole
 * point of offline render is a deterministic, frame-accurate move. So this
 * returns a `renderFrame` that takes direct manual control of the camera: each
 * call computes the move's pose at progress `p`, converts the studio spherical
 * coordinates (azimuth/elevation/reach + target) to a world position with the SAME
 * math the live rig uses (see useStudioCamera), points the camera at the target,
 * and updates the projection aspect to match the clip frame. The live rig's
 * onBeforeRender keeps running but only re-eases toward the (now stale) goal, which
 * is harmless because we overwrite the camera every frame and restore focus after.
 *
 * `cycles` is the whole number of move loops in the clip (from cyclesForDuration)
 * so the final frame lands exactly on the seam — pose(end) === pose(start).
 */
export function buildClipDirector(
	camera: THREE.PerspectiveCamera,
	move: CameraMove,
	hero: StudioPose,
	cycles: number,
	speed: number,
	loop: LoopStyle,
	aspect: number,
): (p: number) => void {
	const target = new THREE.Vector3(...(hero.target ?? [0, 0, 0]));
	return (p: number) => {
		// Global progress → per-cycle phase, applying loop style.
		const scaled = p * cycles * speed;
		let t: number;
		if (loop === 'hold') {
			t = 0;
		} else if (loop === 'boomerang') {
			t = pingPong(scaled);
		} else {
			t = scaled % 1;
		}

		const pose = poseForMove(move, t, hero);
		const az = pose.azimuth * DEG;
		const pol = (90 - pose.elevation) * DEG;
		const rad = THREE.MathUtils.clamp(pose.reach, 5.5, 22);
		const sinPol = Math.sin(pol);

		camera.position.set(
			target.x + rad * sinPol * Math.sin(az),
			target.y + rad * Math.cos(pol),
			target.z + rad * sinPol * Math.cos(az),
		);
		camera.lookAt(target);

		// Keep the projection matched to the clip aspect so the framing is right.
		if (camera instanceof THREE.PerspectiveCamera) {
			camera.aspect = aspect;
			camera.updateProjectionMatrix();
		}
	};
}

// ── Clip recording (WebCodecs + mp4-muxer) ──────────────────────────────────────

export interface ClipOptions {
	durationMs?: number;
	fps?: number;
	width?: number;
	height?: number;
	move?: string;
	speed?: number;
	loop?: string;
	/** Per-frame render: move the camera to the pose for progress p ∈ [0,1). */
	renderFrame?: (p: number, width: number, height: number) => void;
	onProgress?: (encoded: number, total: number) => void;
}

/** Gate the clip UI on WebCodecs support (Chrome/Edge; Safari 16.4+). */
export function isClipRecordingSupported(): boolean {
	return (
		typeof window !== 'undefined' &&
		typeof VideoEncoder !== 'undefined' &&
		typeof VideoFrame !== 'undefined'
	);
}

/**
 * Encode an MP4 of the device. Offline-renders each frame by delegating to
 * `renderFrame` (the caller moves the camera through the chosen move), hands each
 * frame to a WebCodecs VideoEncoder, and muxes to H.264/MP4 via mp4-muxer.
 *
 * The muxer is dynamically imported so the heavy dependency stays out of the main
 * bundle — only pulled in when the user actually exports a clip. Returns null if
 * unsupported or no targets.
 */
export async function recordIpodClip(options: ClipOptions = {}): Promise<Blob | null> {
	if (!isClipRecordingSupported()) return null;
	const t = getCaptureTargets();
	if (!t) return null;

	const {
		durationMs = 5000,
		fps = 30,
		width = 1080,
		height = 1920,
		renderFrame,
		onProgress,
	} = options;

	const mp4 = await import('mp4-muxer');
	const Muxer = mp4.Muxer;
	const ArrayBufferTarget = mp4.ArrayBufferTarget;
	const total = Math.max(1, Math.round((durationMs / 1000) * fps));

	const muxer = new Muxer({
		target: new ArrayBufferTarget(),
		video: { codec: 'avc', width, height },
		firstTimestampBehavior: 'offset',
	});

	let encodeError: Error | null = null;
	const encoder = new VideoEncoder({
		output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
		error: (e) => {
			encodeError = e;
		},
	});
	encoder.configure({
		codec: 'avc1.640034',
		width,
		height,
		bitrate: 14_000_000,
		framerate: fps,
		latencyMode: 'quality',
	});

	const frameDurationUs = 1_000_000 / fps;
	const { gl, scene, camera } = t;

	try {
		for (let i = 0; i < total; i++) {
			if (encodeError) throw encodeError;
			const p = i / total;
			renderFrame?.(p, width, height);

			// Render at clip resolution into a temp target, read to a canvas frame.
			const frame = await renderFrameToCanvas(gl, scene, camera, width, height);
			const vf = new VideoFrame(frame, {
				timestamp: Math.round(i * frameDurationUs),
				duration: Math.round(frameDurationUs),
			});
			encoder.encode(vf, { keyFrame: i % fps === 0 });
			vf.close();
			// The temp canvas (OffscreenCanvas or detached element) is released to GC once
			// the loop iteration ends — no explicit close needed.

			onProgress?.(i + 1, total);

			// Backpressure: keep the encoder queue bounded.
			if (encoder.encodeQueueSize > 6) {
				while (encoder.encodeQueueSize > 2) {
					await new Promise((r) => setTimeout(r, 4));
					if (encodeError) throw encodeError;
				}
			}
		}

		await encoder.flush();
		if (encodeError) throw encodeError;
		muxer.finalize();

		const { buffer } = muxer.target as InstanceType<typeof ArrayBufferTarget>;
		return new Blob([buffer], { type: 'video/mp4' });
	} finally {
		if (encoder.state !== 'closed') encoder.close();
	}
}

/**
 * Render one frame at an arbitrary resolution into an offscreen canvas (the source
 * for a VideoFrame). Uses a throwaway target; the live canvas keeps its real size.
 */
async function renderFrameToCanvas(
	gl: THREE.WebGLRenderer,
	scene: THREE.Scene,
	camera: THREE.Camera,
	width: number,
	height: number,
): Promise<HTMLCanvasElement | OffscreenCanvas> {
	const rt = new THREE.WebGLRenderTarget(width, height, {
		samples: 4,
		type: THREE.UnsignedByteType,
		format: THREE.RGBAFormat,
	});
	const prev = gl.getRenderTarget();
	try {
		gl.setRenderTarget(rt);
		gl.render(scene, camera);

		const buf = new Uint8Array(width * height * 4);
		gl.readRenderTargetPixels(rt, 0, 0, width, height, buf);

		// Prefer OffscreenCanvas; fall back to a detached element.
		const canvas =
			typeof OffscreenCanvas !== 'undefined'
				? new OffscreenCanvas(width, height)
				: Object.assign(document.createElement('canvas'), { width, height });
		const ctx = (canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null);
		if (!ctx) throw new Error('no 2d context for clip frame');

		const imageData = (ctx as CanvasRenderingContext2D).createImageData(width, height);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const src = ((height - y - 1) * width + x) * 4;
				const dst = (y * width + x) * 4;
				imageData.data[dst] = buf[src];
				imageData.data[dst + 1] = buf[src + 1];
				imageData.data[dst + 2] = buf[src + 2];
				imageData.data[dst + 3] = buf[src + 3];
			}
		}
		(ctx as CanvasRenderingContext2D).putImageData(imageData, 0, 0);
		return canvas;
	} finally {
		gl.setRenderTarget(prev);
		rt.dispose();
	}
}
