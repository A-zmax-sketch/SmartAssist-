import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * One value saved on the phone, shared by every screen that shows it.
 * Owner: backend/testing member 1 (data layer).
 *
 * Saved texts, command history, emergency contacts and routines each use
 * one of these. The value lives in memory while the app runs, so screens
 * redraw at once, and is written to the phone (AsyncStorage) after every
 * change, so it is still there after the app is closed.
 *
 *   const savedTexts = persisted('smartassist.savedTexts.v1', [], cleanSavedTexts);
 *   const list = savedTexts.use();          // in a screen: redraws on change
 *   await savedTexts.update((list) => [...list, item]);
 *
 * The ".v1" in each key is its format. If a format ever changes, use a new
 * key, so an old phone's data can't break the app.
 */
export type Persisted<T> = {
  /** Reads the saved value from the phone, once. Later calls reuse it. */
  load: () => Promise<T>;
  /** The value now (the starting value until load() has finished). */
  get: () => T;
  /** Replaces the value and saves it. */
  set: (value: T) => Promise<void>;
  /** Changes the value from the latest one (loading it first if needed) and saves it. */
  update: (change: (value: T) => T) => Promise<T>;
  /** In a component: the value, redrawing whenever it changes. Loads it on first use. */
  use: () => T;
  /** Called on every change. Returns a function that stops it. */
  subscribe: (listener: () => void) => () => void;
};

const everyStore: { forget: () => void }[] = [];

/**
 * @param key      The name it is saved under on the phone.
 * @param initial  The value before anything has been saved.
 * @param clean    Turns whatever was read from the phone into a safe value.
 *                 It must cope with anything (an old format, a broken file)
 *                 and return `initial` or a tidied value, never throw.
 */
export function persisted<T>(key: string, initial: T, clean: (saved: unknown) => T): Persisted<T> {
  let value = initial;
  let loading: Promise<T> | null = null;
  const listeners = new Set<() => void>();

  const notify = () => listeners.forEach((listener) => listener());

  const load = () => {
    loading ??= AsyncStorage.getItem(key)
      .then((text) => {
        value = text == null ? initial : clean(JSON.parse(text));
        return value;
      })
      .catch(() => value) // unreadable: keep the starting value, the app still works
      .finally(notify);
    return loading;
  };

  const set = async (next: T) => {
    value = next;
    notify();
    try {
      await AsyncStorage.setItem(key, JSON.stringify(next));
    } catch {
      // The phone is full or storage failed: the change still holds until the app closes.
    }
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const get = () => value;

  const store: Persisted<T> = {
    load,
    get,
    set,
    async update(change) {
      await load();
      const next = change(value);
      await set(next);
      return next;
    },
    use() {
      useEffect(() => {
        void load();
      }, []);
      return useSyncExternalStore(subscribe, get, get);
    },
    subscribe,
  };

  everyStore.push({
    forget: () => {
      value = initial;
      loading = null;
    },
  });
  return store;
}

/** Tests only: forget every value in memory, so the next load() reads the phone again. */
export function forgetAllForTests() {
  everyStore.forEach((store) => store.forget());
}

// ---------------------------------------------------------------------------
// Small helpers for clean() functions
// ---------------------------------------------------------------------------

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A trimmed string, or null if it isn't one or is empty. */
export function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** An id for a new item: the time plus a little randomness, unique enough on one phone. */
export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
