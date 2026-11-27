import { isRecord, newId, persisted, text } from '@/storage/persisted';

/**
 * Up to three people to call in an emergency: groundwork for a future SOS
 * feature. Owner: backend/testing member 1 (data layer and screen).
 */
export type EmergencyContact = {
  id: string;
  name: string;
  number: string;
};

export const MAX_EMERGENCY_CONTACTS = 3;

/**
 * Keeps the digits, a leading + and spaces, so "0803-123 4567" stays
 * readable but "call me" isn't a number. Null if there are fewer than 3 digits.
 */
export function cleanNumber(number: string): string | null {
  const tidy = number.replace(/[^\d+ ]/g, ' ').replace(/(?!^)\+/g, '').replace(/\s+/g, ' ').trim();
  return tidy.replace(/\D/g, '').length >= 3 ? tidy : null;
}

function cleanContacts(saved: unknown): EmergencyContact[] {
  if (!Array.isArray(saved)) return [];
  return saved
    .flatMap((item) => {
      if (!isRecord(item)) return [];
      const name = text(item.name);
      const number = typeof item.number === 'string' ? cleanNumber(item.number) : null;
      return name && number ? [{ id: text(item.id) ?? newId(), name, number }] : [];
    })
    .slice(0, MAX_EMERGENCY_CONTACTS);
}

export const emergencyContacts = persisted<EmergencyContact[]>(
  'smartassist.emergencyContacts.v1',
  [],
  cleanContacts,
);

export type AddContactResult = 'added' | 'needName' | 'badNumber' | 'full';

export async function addEmergencyContact(name: string, number: string): Promise<AddContactResult> {
  const cleanName = name.trim();
  const cleanNum = cleanNumber(number);
  if (!cleanName) return 'needName';
  if (!cleanNum) return 'badNumber';
  await emergencyContacts.load();
  if (emergencyContacts.get().length >= MAX_EMERGENCY_CONTACTS) return 'full';
  await emergencyContacts.update((list) => [...list, { id: newId(), name: cleanName, number: cleanNum }]);
  return 'added';
}

export async function removeEmergencyContact(id: string): Promise<void> {
  await emergencyContacts.update((list) => list.filter((contact) => contact.id !== id));
}
