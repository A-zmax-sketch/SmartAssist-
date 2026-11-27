import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BigButton } from '@/components/BigButton';
import { Screen } from '@/components/Screen';
import { useFeedback } from '@/services/feedback';
import {
  deleteRoutine,
  routineProgress,
  routines,
  saveRoutine,
  stepsFromText,
  type Routine,
  type SaveRoutineResult,
} from '@/storage/routinesStore';
import { BORDER_WIDTH, RADIUS, TARGET_GAP } from '@/theme/layout';
import { LINE_HEIGHT } from '@/theme/typography';
import { useAppTheme } from '@/theme/ThemeContext';

const SAVE_PROBLEMS: Record<Exclude<SaveRoutineResult, 'saved'>, string> = {
  needName: 'Give the routine a name, like “Make tea”.',
  needSteps: 'Add at least one step, one per line.',
  nameTaken: 'There is already a routine with that name. Choose another name.',
};

/**
 * Routines: make and play step-by-step routines.
 * Owner: backend/testing member 1.
 *
 * A list of routines (Start, Delete), a Continue card when one was left
 * part-way, and Add routine (a name, then the steps one per line).
 * Start opens the player, which reads one step at a time.
 * By voice: "start laundry", then "next", "repeat", "stop", "continue".
 */
export default function RoutinesScreen() {
  const { colors } = useAppTheme();
  const feedback = useFeedback();
  const list = routines.use();
  const progress = routineProgress.use();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Routine | null>(null);

  const inProgress = progress ? list.find((r) => r.id === progress.routineId) : undefined;

  const start = async (routine: Routine) => {
    await routineProgress.set({ routineId: routine.id, step: 0 });
    router.push('/routine-player');
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const name = deleting.name;
    setDeleting(null);
    await deleteRoutine(deleting.id);
    void feedback.say(`Deleted ${name}.`);
  };

  return (
    <Screen title="Routines">
      <AppText variant="muted">Step-by-step help for everyday jobs. Say “Start” and a routine’s name, like “Start laundry”.</AppText>

      {inProgress && progress && (
        <View style={[styles.card, { borderColor: colors.primary, backgroundColor: colors.surface }]}>
          <AppText variant="button">
            {inProgress.name}: step {Math.min(progress.step + 1, inProgress.steps.length)} of {inProgress.steps.length}
          </AppText>
          <BigButton
            label="Continue"
            spokenLabel={`Continue ${inProgress.name}`}
            icon="play-forward"
            hint="Carries on from the step you stopped at."
            onPress={() => router.push('/routine-player')}
          />
        </View>
      )}

      {deleting && (
        <View style={[styles.card, { borderColor: colors.danger, backgroundColor: colors.surface }]} accessibilityLiveRegion="polite">
          <AppText variant="button">Delete “{deleting.name}”?</AppText>
          <View style={styles.row}>
            <View style={styles.half}>
              <BigButton label="Yes, delete" icon="trash" variant="danger" onPress={() => void confirmDelete()} />
            </View>
            <View style={styles.half}>
              <BigButton label="No, keep it" icon="close" variant="secondary" onPress={() => setDeleting(null)} />
            </View>
          </View>
        </View>
      )}

      {list.length === 0 && <AppText>No routines yet. Add one below.</AppText>}

      {list.map((routine) => (
        <View key={routine.id} style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <AppText variant="button">{routine.name}</AppText>
          <AppText variant="muted">
            {routine.steps.length === 1 ? '1 step' : `${routine.steps.length} steps`}. First: {routine.steps[0]}
          </AppText>
          <View style={styles.row}>
            <View style={styles.half}>
              <BigButton
                label="Start"
                spokenLabel={`Start ${routine.name}`}
                icon="play"
                hint="Reads the first step."
                onPress={() => void start(routine)}
              />
            </View>
            <View style={styles.half}>
              <BigButton
                label="Delete"
                spokenLabel={`Delete ${routine.name}`}
                icon="trash"
                variant="secondary"
                hint="Asks first."
                onPress={() => setDeleting(routine)}
              />
            </View>
          </View>
        </View>
      ))}

      {adding ? (
        <AddRoutine onDone={() => setAdding(false)} />
      ) : (
        <BigButton label="Add routine" icon="add-circle" variant="secondary" onPress={() => setAdding(true)} />
      )}
    </Screen>
  );
}

function AddRoutine({ onDone }: { onDone: () => void }) {
  const { colors, sizes, fonts } = useAppTheme();
  const feedback = useFeedback();
  const [name, setName] = useState('');
  const [steps, setSteps] = useState('');
  const [problem, setProblem] = useState('');

  const inputStyle = {
    color: colors.text,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    fontFamily: fonts.regular,
    fontSize: sizes.body,
    lineHeight: Math.round(sizes.body * LINE_HEIGHT),
  };

  const save = async () => {
    const result = await saveRoutine(name, stepsFromText(steps));
    if (result === 'saved') {
      void feedback.say(`Saved ${name.trim()}.`);
      onDone();
    } else {
      setProblem(SAVE_PROBLEMS[result]);
      void feedback.say(SAVE_PROBLEMS[result], 'notUnderstood');
    }
  };

  return (
    <View style={styles.form}>
      <AppText variant="button">New routine</AppText>
      <AppText>Name</AppText>
      <TextInput
        value={name}
        onChangeText={setName}
        accessibilityLabel="Routine name"
        placeholder="For example: Make tea"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, inputStyle]}
      />
      <AppText>Steps, one per line</AppText>
      <TextInput
        value={steps}
        onChangeText={setSteps}
        multiline
        textAlignVertical="top"
        accessibilityLabel="Steps, one per line"
        placeholder={'Boil the water.\nPut a tea bag in the cup.\nPour the water.'}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, styles.steps, inputStyle]}
      />
      {problem !== '' && (
        <AppText color={colors.danger} accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      )}
      <View style={styles.row}>
        <View style={styles.half}>
          <BigButton label="Save routine" icon="checkmark" onPress={() => void save()} />
        </View>
        <View style={styles.half}>
          <BigButton label="Cancel" icon="close" variant="secondary" onPress={onDone} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: BORDER_WIDTH,
    borderRadius: RADIUS,
    padding: 16,
    gap: 12,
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
  steps: {
    minHeight: 160,
  },
});
