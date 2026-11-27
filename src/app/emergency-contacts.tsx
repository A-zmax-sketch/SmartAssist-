import { useState } from 'react';
import { Linking, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BigButton } from '@/components/BigButton';
import { Screen } from '@/components/Screen';
import { useFeedback } from '@/services/feedback';
import {
  addEmergencyContact,
  emergencyContacts,
  MAX_EMERGENCY_CONTACTS,
  removeEmergencyContact,
  type AddContactResult,
  type EmergencyContact,
} from '@/storage/emergencyContactsStore';
import { BORDER_WIDTH, RADIUS, TARGET_GAP } from '@/theme/layout';
import { LINE_HEIGHT } from '@/theme/typography';
import { useAppTheme } from '@/theme/ThemeContext';

const ADD_PROBLEMS: Record<Exclude<AddContactResult, 'added'>, string> = {
  needName: 'Type the person’s name.',
  badNumber: 'Type a phone number, like 0803 123 4567.',
  full: `You can keep up to ${MAX_EMERGENCY_CONTACTS} emergency contacts. Remove one first.`,
};

/**
 * Emergency Contacts: up to three people to call with one tap. Groundwork
 * for a future SOS feature. Owner: backend/testing member 1.
 * Call opens the phone's dialler with the number (the phone may ask
 * "Call?" first). Remove asks first.
 */
export default function EmergencyContactsScreen() {
  const { colors } = useAppTheme();
  const list = emergencyContacts.use();
  const feedback = useFeedback();
  const [removing, setRemoving] = useState<EmergencyContact | null>(null);
  const full = list.length >= MAX_EMERGENCY_CONTACTS;

  const call = (contact: EmergencyContact) => {
    void feedback.say(`Calling ${contact.name}.`);
    void Linking.openURL(`tel:${contact.number.replace(/\s/g, '')}`).catch(() =>
      feedback.say('This phone can’t make calls.', 'notUnderstood'),
    );
  };

  const remove = async () => {
    if (!removing) return;
    const name = removing.name;
    setRemoving(null);
    await removeEmergencyContact(removing.id);
    void feedback.say(`Removed ${name}.`);
  };

  return (
    <Screen title="Emergency Contacts">
      <AppText>Up to {MAX_EMERGENCY_CONTACTS} people you can call with one tap.</AppText>

      {removing && (
        <View style={[styles.card, { borderColor: colors.danger, backgroundColor: colors.surface }]} accessibilityLiveRegion="polite">
          <AppText variant="button">Remove {removing.name}?</AppText>
          <View style={styles.row}>
            <View style={styles.half}>
              <BigButton label="Yes, remove" icon="trash" variant="danger" onPress={() => void remove()} />
            </View>
            <View style={styles.half}>
              <BigButton label="No, keep" icon="close" variant="secondary" onPress={() => setRemoving(null)} />
            </View>
          </View>
        </View>
      )}

      {list.length === 0 && <AppText variant="muted">No emergency contacts yet. Add one below.</AppText>}
      {list.map((contact) => (
        <View key={contact.id} style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <AppText variant="button">{contact.name}</AppText>
          <AppText>{contact.number}</AppText>
          <View style={styles.row}>
            <View style={styles.half}>
              <BigButton label="Call" spokenLabel={`Call ${contact.name}`} icon="call" onPress={() => call(contact)} />
            </View>
            <View style={styles.half}>
              <BigButton
                label="Remove"
                spokenLabel={`Remove ${contact.name}`}
                icon="trash"
                variant="secondary"
                hint="Asks first."
                onPress={() => setRemoving(contact)}
              />
            </View>
          </View>
        </View>
      ))}

      {full ? (
        <AppText variant="muted">{ADD_PROBLEMS.full}</AppText>
      ) : (
        <AddContact />
      )}
    </Screen>
  );
}

function AddContact() {
  const { colors, sizes, fonts } = useAppTheme();
  const feedback = useFeedback();
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [problem, setProblem] = useState('');

  const inputStyle = [
    styles.input,
    {
      color: colors.text,
      backgroundColor: colors.surface,
      borderColor: colors.border,
      fontFamily: fonts.regular,
      fontSize: sizes.body,
      lineHeight: Math.round(sizes.body * LINE_HEIGHT),
    },
  ];

  const add = async () => {
    const result = await addEmergencyContact(name, number);
    if (result === 'added') {
      void feedback.say(`Added ${name.trim()}.`);
      setName('');
      setNumber('');
      setProblem('');
    } else {
      setProblem(ADD_PROBLEMS[result]);
      void feedback.say(ADD_PROBLEMS[result], 'notUnderstood');
    }
  };

  return (
    <View style={styles.form}>
      <AppText variant="button">Add a contact</AppText>
      <AppText>Name</AppText>
      <TextInput
        value={name}
        onChangeText={setName}
        accessibilityLabel="Contact name"
        placeholder="For example: Mum"
        placeholderTextColor={colors.textMuted}
        autoComplete="name"
        style={inputStyle}
      />
      <AppText>Phone number</AppText>
      <TextInput
        value={number}
        onChangeText={setNumber}
        accessibilityLabel="Phone number"
        placeholder="For example: 0803 123 4567"
        placeholderTextColor={colors.textMuted}
        keyboardType="phone-pad"
        autoComplete="tel"
        style={inputStyle}
      />
      {problem !== '' && (
        <AppText color={colors.danger} accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      )}
      <BigButton label="Add contact" icon="person-add" onPress={() => void add()} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: BORDER_WIDTH,
    borderRadius: RADIUS,
    padding: 16,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TARGET_GAP,
  },
  half: {
    flexGrow: 1,
    flexBasis: 140,
  },
  form: {
    gap: 12,
  },
  input: {
    minHeight: 64,
    borderWidth: BORDER_WIDTH,
    borderRadius: RADIUS,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
});
