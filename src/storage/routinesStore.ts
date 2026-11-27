import { isRecord, newId, persisted, text } from '@/storage/persisted';

/**
 * Personal voice routines: a named list of steps, read one at a time.
 * "Start laundry" reads step 1; "Next" moves on; "Continue" picks up where
 * the user left off, even after closing the app.
 * Owner: backend/testing member 1 (storage). Member 2 owns the commands.
 */
export type Routine = {
  id: string;
  name: string;
  steps: string[];
};

/** Where the user is in a routine, so "Continue" can pick up from there. */
export type RoutineProgress = {
  routineId: string;
  /** Counting from 0. */
  step: number;
};

/** A first routine, so the screen and "Start laundry" work straight away. */
export const EXAMPLE_ROUTINE: Routine = {
  id: 'example-laundry',
  name: 'Laundry',
  steps: [
    'Sort whites and colours.',
    'Put one pile in the machine.',
    'Add one cap of soap.',
    'Choose the 40 degree wash and press Start.',
    'When it beeps, hang the clothes to dry.',
  ],
};

export const MAX_STEPS = 30;

function cleanRoutines(saved: unknown): Routine[] {
  if (!Array.isArray(saved)) return [EXAMPLE_ROUTINE];
  return saved.flatMap((item) => {
    if (!isRecord(item)) return [];
    const name = text(item.name);
    const steps = Array.isArray(item.steps) ? item.steps.map(text).filter((step) => step !== null) : [];
    return name && steps.length > 0 ? [{ id: text(item.id) ?? newId(), name, steps: steps.slice(0, MAX_STEPS) }] : [];
  });
}

function cleanProgress(saved: unknown): RoutineProgress | null {
  if (!isRecord(saved)) return null;
  const routineId = text(saved.routineId);
  return routineId && typeof saved.step === 'number' && saved.step >= 0 ? { routineId, step: saved.step } : null;
}

export const routines = persisted<Routine[]>('smartassist.routines.v1', [EXAMPLE_ROUTINE], cleanRoutines);
export const routineProgress = persisted<RoutineProgress | null>(
  'smartassist.routineProgress.v1',
  null,
  cleanProgress,
);

/** Steps typed one per line; blank lines are skipped. */
export function stepsFromText(lines: string): string[] {
  return lines
    .split(/\n/)
    .map((line) => line.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, MAX_STEPS);
}

export type SaveRoutineResult = 'saved' | 'needName' | 'needSteps' | 'nameTaken';

/** Adds a routine, or replaces the one with `id`. Names must be different, so "Start …" knows which. */
export async function saveRoutine(name: string, steps: string[], id?: string): Promise<SaveRoutineResult> {
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const cleanSteps = steps.map((step) => step.trim()).filter(Boolean);
  if (!cleanName) return 'needName';
  if (cleanSteps.length === 0) return 'needSteps';
  await routines.load();
  const sameName = routines.get().find((r) => r.name.toLowerCase() === cleanName.toLowerCase() && r.id !== id);
  if (sameName) return 'nameTaken';
  const routine = { id: id ?? newId(), name: cleanName, steps: cleanSteps.slice(0, MAX_STEPS) };
  await routines.update((list) =>
    id && list.some((r) => r.id === id) ? list.map((r) => (r.id === id ? routine : r)) : [...list, routine],
  );
  return 'saved';
}

export async function deleteRoutine(id: string): Promise<void> {
  await routines.update((list) => list.filter((r) => r.id !== id));
  if (routineProgress.get()?.routineId === id) {
    await routineProgress.set(null);
  }
}

/**
 * The routine whose name best fits what was said: the whole name first,
 * then a name that contains the words ("laundry" finds "Weekly laundry").
 */
export function findRoutine(spoken: string, list: Routine[]): Routine | null {
  const wanted = spoken.toLowerCase().replace(/^(my|the)\s+/, '').replace(/\s+routine$/, '').trim();
  if (!wanted) return null;
  return (
    list.find((r) => r.name.toLowerCase() === wanted) ??
    list.find((r) => r.name.toLowerCase().includes(wanted)) ??
    list.find((r) => wanted.includes(r.name.toLowerCase())) ??
    null
  );
}
