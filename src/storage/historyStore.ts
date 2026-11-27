import { isRecord, newId, persisted, text } from '@/storage/persisted';

/**
 * Command History: every voice or typed command, what was heard and what
 * SmartAssist did. Useful for the user, for testing and for the demo.
 * Owner: backend/testing member 1 (data layer). The screen is The Revenant's.
 */
export type HistoryEntry = {
  id: string;
  /** When, in milliseconds since 1970. */
  at: number;
  /** The words as heard (or typed). */
  heard: string;
  /** What SmartAssist answered or did, e.g. "Text size: Large". */
  did: string;
};

/** Older entries drop off after this many. */
export const MAX_HISTORY = 50;

function cleanHistory(saved: unknown): HistoryEntry[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((item) => {
    if (!isRecord(item) || typeof item.at !== 'number') return [];
    const heard = text(item.heard);
    if (!heard) return [];
    return [{ id: text(item.id) ?? newId(), at: item.at, heard, did: text(item.did) ?? '' }];
  });
}

/** Newest first. */
export const commandHistory = persisted<HistoryEntry[]>('smartassist.history.v1', [], cleanHistory);

/** Adds a command to the top of the history. */
export async function logCommand(heard: string, did: string, at = Date.now()): Promise<void> {
  const words = heard.trim();
  if (!words) return;
  await commandHistory.update((list) => [{ id: newId(), at, heard: words, did }, ...list].slice(0, MAX_HISTORY));
}

export async function clearHistory(): Promise<void> {
  await commandHistory.set([]);
}
