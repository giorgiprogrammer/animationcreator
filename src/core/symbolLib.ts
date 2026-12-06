import type { LayerProps, PlayMode, SymbolDef } from './types';

/*
 * The movie's symbol library, as the renderer sees it. Symbols belong to the project;
 * the editor tells this module where they are, so drawing an instance needs no extra arguments.
 */

let source: () => readonly SymbolDef[] = () => [];

export const setSymbolSource = (f: () => readonly SymbolDef[]) => { source = f; };
export const allSymbols = () => source();
export const symbolById = (id: string) => source().find((s) => s.id === id) ?? null;

export const PLAY_MODES: PlayMode[] = ['loop', 'once', 'pingpong'];
export const PLAY_NAME: Record<PlayMode, string> = { loop: 'Loop', once: 'Play once', pingpong: 'Ping-pong' };

/**
 * The moment of the symbol's own timeline an instance shows at scene time `t`:
 * it waits on `offset` until `start`, then runs at `speed` and loops, stops at the end, or goes back and forth.
 */
export function symTime(P: LayerProps, D: number, t: number): number {
  if (!(D > 0)) return 0;
  const u = Math.max(0, t - P.start) * P.speed + P.offset;
  if (P.play === 'once') return Math.min(D, Math.max(0, u));
  if (P.play === 'pingpong') {
    const m = ((u % (2 * D)) + 2 * D) % (2 * D);
    return m <= D ? m : 2 * D - m;
  }
  return ((u % D) + D) % D;
}

/** Symbols that `id` uses, directly or inside other symbols (to refuse a symbol inside itself). */
export function usedBy(id: string, seen = new Set<string>()): Set<string> {
  const S = symbolById(id);
  if (!S || seen.has(id)) return seen;
  seen.add(id);
  for (const L of S.layers) if (L.type === 'symbol') usedBy(L.props.symbol, seen);
  return seen;
}
