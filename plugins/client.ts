/**
 * Client startup — hydrate session-transient slices whose persisted fields were
 * saved separately from their live state.
 *
 * The camera slice keeps goal/pose as always-defaulted live state (they change
 * every frame and are never persisted); only the discrete fields focus/locked/
 * showOrigin survive a reload. This plugin merges those persisted fields over the
 * defaults once on client boot. Runs only on the client (localStorage is SSR-null).
 */
import { defineNuxtPlugin } from '#app';
import { useIpodStore } from '~/stores/ipod';

export default defineNuxtPlugin(() => {
	if (import.meta.server) return;
	const store = useIpodStore();
	store.hydrateCamera();
});
