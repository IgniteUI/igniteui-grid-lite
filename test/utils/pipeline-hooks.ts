import type { DataPipelineHook } from '../../src/internal/types.js';

/** A pending pipeline hook call. */
export type HookCall<T> = { data: T[]; resolve: (view: T[]) => void };

/** A pipeline hook whose calls the test resolves, in any order. */
export function deferredHook<T extends object>(calls: HookCall<T>[]): DataPipelineHook<T> {
  return ({ data }) => new Promise((resolve) => calls.push({ data, resolve }));
}
