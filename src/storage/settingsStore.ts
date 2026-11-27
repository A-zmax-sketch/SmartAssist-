import AsyncStorage from '@react-native-async-storage/async-storage';

import { isRecord } from '@/storage/persisted';
import { TEXT_SIZE_LEVELS, type TextSizeLevel } from '@/theme/typography';

/**
 * Everything the user can change in Settings, plus whether they have
 * seen the Welcome screen. Saved on the phone, so it survives closing the app.
 * Owner: backend/testing member 1 (data layer).
 */
export type Settings = {
  textSize: TextSizeLevel;
  highContrast: boolean;
  /** Say each button's name aloud when it is tapped. */
  speakButtons: boolean;
  /** Speech speed: 1 is normal, 0.5 is half speed, 2 is double. */
  voiceRate: number;
  /** Voice pitch: 1 is normal. */
  voicePitch: number;
  hasSeenWelcome: boolean;
  /** Quiet mode: vibration and large on-screen words instead of speech. */
  quietMode: boolean;
  /** Vibrate on every tap and for each voice state. */
  vibration: boolean;
  /** Longer spoken replies that also say what to do next. */
  detailedReplies: boolean;
  /** How Find gives directions: "left, right, up, down" or clock-face ("at 3 o'clock"). */
  directions: 'leftRight' | 'clock';
};

export const DEFAULT_SETTINGS: Settings = {
  textSize: 'normal',
  highContrast: false,
  speakButtons: false,
  voiceRate: 1,
  voicePitch: 1,
  hasSeenWelcome: false,
  quietMode: false,
  vibration: true,
  detailedReplies: false,
  directions: 'leftRight',
};

/** The name the settings are saved under on the phone. */
export const SETTINGS_KEY = 'smartassist.settings.v1';

/** Voice speed and pitch are kept between these, so a broken value can't make the voice unusable. */
const VOICE_RANGE = { min: 0.5, max: 2 };

/**
 * Turns whatever was saved into safe settings: anything missing, of the
 * wrong type or out of range falls back to its default. Settings added in a
 * later version of the app simply start at their default.
 */
export function cleanSettings(saved: unknown): Settings {
  if (!isRecord(saved)) {
    return DEFAULT_SETTINGS;
  }
  const flag = (key: keyof Settings) =>
    typeof saved[key] === 'boolean' ? (saved[key] as boolean) : (DEFAULT_SETTINGS[key] as boolean);
  const voice = (key: 'voiceRate' | 'voicePitch') => {
    const value = saved[key];
    return typeof value === 'number' && value >= VOICE_RANGE.min && value <= VOICE_RANGE.max
      ? value
      : DEFAULT_SETTINGS[key];
  };
  return {
    textSize: TEXT_SIZE_LEVELS.includes(saved.textSize as TextSizeLevel)
      ? (saved.textSize as TextSizeLevel)
      : DEFAULT_SETTINGS.textSize,
    highContrast: flag('highContrast'),
    speakButtons: flag('speakButtons'),
    voiceRate: voice('voiceRate'),
    voicePitch: voice('voicePitch'),
    hasSeenWelcome: flag('hasSeenWelcome'),
    quietMode: flag('quietMode'),
    vibration: flag('vibration'),
    detailedReplies: flag('detailedReplies'),
    directions: saved.directions === 'clock' ? 'clock' : 'leftRight',
  };
}

/** The saved settings, or the defaults on first use or if they can't be read. */
export async function loadSettings(): Promise<Settings> {
  try {
    const text = await AsyncStorage.getItem(SETTINGS_KEY);
    return text == null ? DEFAULT_SETTINGS : cleanSettings(JSON.parse(text));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Saves the settings. If the phone can't save, they still hold until the app closes. */
export async function saveSettings(settings: Settings): Promise<void> {
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Nothing more to do: the app keeps working with the settings in memory.
  }
}
