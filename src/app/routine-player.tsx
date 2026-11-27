import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { BigButton } from '@/components/BigButton';
import { Screen } from '@/components/Screen';
import { useFeedback } from '@/services/feedback';
import { setLastPlayer, useScreenRequests } from '@/services/screenRequests';
import { stopSpeaking } from '@/services/speech';
import { routineProgress, routines, type Routine } from '@/storage/routinesStore';
import { BORDER_WIDTH, RADIUS, TARGET_GAP } from '@/theme/layout';
import { useAppTheme } from '@/theme/ThemeContext';

/** "Laundry, step 1 of 5: Sort whites and colours." */
export function stepSentence(routine: Routine, step: number): string {
  return `${routine.name}, step ${step + 1} of ${routine.steps.length}: ${routine.steps[step]}`;
}

export const finishedSentence = (routine: Routine) => `That was the last step. ${routine.name} is done.`;

/**
 * The routine player: one step at a time, in huge text, read aloud.
 * Owner: backend/testing member 1 (routines). Commands by member 2.
 *
 * Next, Repeat, Previous and Stop, by button or by voice ("next", "repeat",
 * "stop"). The step is saved on the phone, so "Continue" (or the Continue
 * card on Routines) picks up there later. Finishing the last step clears it.
 */
export default function RoutinePlayerScreen() {
  const { colors, sizes, fonts } = useAppTheme();
  const feedback = useFeedback();
  const progress = routineProgress.use();
  const list = routines.use();
  const routine = progress ? (list.find((r) => r.id === progress.routineId) ?? null) : null;
  const step = routine && progress ? Math.min(progress.step, routine.steps.length - 1) : 0;

  // Leaving the screen stops the voice; the place stays saved.
  useFocusEffect(useCallback(() => () => void stopSpeaking(), []));

  const read = useCallback(
    (r: Routine, s: number) => {
      setLastPlayer('routine');
      void feedback.say(stepSentence(r, s), 'nextStep');
    },
    [feedback],
  );

  const goTo = async (s: number) => {
    if (!routine) return;
    await routineProgress.set({ routineId: routine.id, step: s });
    feedback.buzz('nextStep');
    read(routine, s);
  };

  const next = async () => {
    if (!routine) return;
    if (step + 1 >= routine.steps.length) {
      await routineProgress.set(null);
      feedback.buzz('done');
      void feedback.say(finishedSentence(routine));
      router.dismissTo('/routines');
      return;
    }
    await goTo(step + 1);
  };

  const previous = () => goTo(Math.max(step - 1, 0));
  const repeat = () => routine && read(routine, step);
  const stop = () => {
    void stopSpeaking();
    router.dismissTo('/routines');
  };

  // Voice commands come first, so a "next" said elsewhere isn't read on top of the current step.
  const readOnOpen = useRef(true);
  useScreenRequests('routine', (request) => {
    if (!routine) return;
    switch (request.action) {
      case 'start':
      case 'repeat':
      case 'continue':
        readOnOpen.current = false;
        read(routine, step);
        break;
      case 'next':
        readOnOpen.current = false;
        void next();
        break;
      case 'previous':
        readOnOpen.current = false;
        void previous();
        break;
      case 'pause':
        void stopSpeaking();
        break;
      case 'stop':
        stop();
        break;
    }
  });

  // Otherwise read the step when the player opens (from Routines, or "start laundry").
  useEffect(() => {
    if (readOnOpen.current && routine) {
      readOnOpen.current = false;
      read(routine, step);
    }
  }, [routine, step, read]);

  if (!routine) {
    return (
      <Screen title="Routine">
        <AppText>No routine is going. Choose one on the Routines screen.</AppText>
        <BigButton label="Routines" icon="list" onPress={() => router.dismissTo('/routines')} />
      </Screen>
    );
  }

  const last = step + 1 >= routine.steps.length;

  return (
    <Screen title={routine.name}>
      <AppText variant="muted">
        Step {step + 1} of {routine.steps.length}
      </AppText>
      <View
        style={[styles.step, { borderColor: colors.primary, backgroundColor: colors.surface }]}
        accessibilityLiveRegion="polite">
        <AppText
          style={{ fontFamily: fonts.bold, fontSize: sizes.title, lineHeight: Math.round(sizes.title * 1.3) }}>
          {routine.steps[step]}
        </AppText>
      </View>

      <BigButton
        label={last ? 'Finish' : 'Next'}
        icon={last ? 'checkmark-done' : 'arrow-forward'}
        hint={last ? 'Finishes the routine.' : 'Goes to the next step and reads it.'}
        onPress={() => void next()}
      />
      <View style={styles.row}>
        <View style={styles.half}>
          <BigButton label="Repeat" icon="refresh" variant="secondary" hint="Reads this step again." onPress={repeat} />
        </View>
        <View style={styles.half}>
          <BigButton
            label="Previous"
            icon="arrow-back-circle"
            variant="secondary"
            hint="Goes back one step."
            disabled={step === 0}
            onPress={() => void previous()}
          />
        </View>
      </View>
      <BigButton label="Stop" icon="stop" variant="danger" hint="Stops for now. Continue later from this step." onPress={stop} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  step: {
    borderWidth: BORDER_WIDTH * 2,
    borderRadius: RADIUS,
    padding: 20,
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
});
