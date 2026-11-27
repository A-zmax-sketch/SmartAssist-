import { isRecord, newId, persisted, text } from '@/storage/persisted';

/**
 * Texts saved from Read Aloud, to replay later on the Saved Texts screen.
 * Owner: backend/testing member 1 (data layer).
 */
export type SavedText = {
  id: string;
  /** The first few words, shown in the list and spoken by "Play". */
  title: string;
  text: string;
  /** When it was saved, in milliseconds since 1970. */
  savedAt: number;
};

/** The list is kept to this many; saving one more drops the oldest. */
export const MAX_SAVED_TEXTS = 100;
/** A title is the text's first line, cut to about this many letters at a space. */
const TITLE_LENGTH = 40;

/** "Bus times. The 42 leaves at…" → "Bus times." (first line, cut at a space). */
export function titleFor(fullText: string): string {
  const firstLine = fullText.trim().split(/\n/)[0].replace(/\s+/g, ' ');
  if (firstLine.length <= TITLE_LENGTH) {
    return firstLine;
  }
  const cut = firstLine.lastIndexOf(' ', TITLE_LENGTH);
  return `${firstLine.slice(0, cut > 0 ? cut : TITLE_LENGTH)}…`;
}

function cleanSavedTexts(saved: unknown): SavedText[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((item) => {
    if (!isRecord(item)) return [];
    const body = text(item.text);
    if (!body) return [];
    return [
      {
        id: text(item.id) ?? newId(),
        title: text(item.title) ?? titleFor(body),
        text: body,
        savedAt: typeof item.savedAt === 'number' ? item.savedAt : 0,
      },
    ];
  });
}

/** Newest first. */
export const savedTexts = persisted<SavedText[]>('smartassist.savedTexts.v1', [], cleanSavedTexts);

/**
 * Saves a text, newest first. Saving the same words again moves them to
 * the top instead of making a copy. Returns null for empty text.
 */
export async function saveText(fullText: string, now = Date.now()): Promise<SavedText | null> {
  const body = fullText.trim();
  if (!body) return null;
  const item: SavedText = { id: newId(), title: titleFor(body), text: body, savedAt: now };
  await savedTexts.update((list) => [item, ...list.filter((old) => old.text !== body)].slice(0, MAX_SAVED_TEXTS));
  return item;
}

export async function deleteSavedText(id: string): Promise<void> {
  await savedTexts.update((list) => list.filter((item) => item.id !== id));
}
