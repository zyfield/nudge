export type ReplaceState = {
  crossBlock: boolean;
  chars: number;
  finish?: string;
};

const MAX_CHARS = 2000;

/**
 * A rewrite may only be written back when the selection is one block, short
 * enough for the model to have seen all of it, and the answer finished
 * cleanly (a truncated answer would silently delete page content).
 */
export function canReplace(state: ReplaceState): boolean {
  return !state.crossBlock && state.chars <= MAX_CHARS && state.finish === "stop";
}
