/**
 * iPod 3D studio — library barrel.
 *
 * Framework-free core (no Vue, no three except geometry/camera/color-resolve).
 * The single import surface for the store, renderer, and export pipeline.
 */

export * from './types';
export * from './color';
export * from './presets';
export * from './dimensions';
export * from './geometry';
export * from './camera';
export * from './lighting';
export * from './owned-finish';
export { ColorResolvePass } from './color-resolve';
export * from './materials';
export * from './color-format';
export * from './studio-themes';
