import { useEffect, useState } from "react";
import { View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Text } from "../Text";
import { Button } from "../Button";
import { useTheme } from "../../lib/useTheme";
import { HAIRLINE, radius, space } from "../../theme";
import { startTrial, trialAvailable } from "../../lib/api";

const DISMISSED = "duro.trial-card.dismissed";

/*
 * "Try Pro free for 7 days", at the end of a plan (owner, 6 Dec 2026): after
 * a plan is the moment Pro makes sense (Durobot to change it, Surprise mode
 * to send it). Shown to a signed-in free account that has not had the trial
 * and has not said no; given by Duro! itself (0119), nothing to pay or cancel.
 */
export function TrialCard({ onStarted }: { onStarted?: () => void }) {
  const c = useTheme();
  const [state, setState] = useState<"hidden" | "offer" | "busy" | "done" | string>("hidden");

  useEffect(() => {
    let live = true;
    void (async () => {
      if (await AsyncStorage.getItem(DISMISSED).catch(() => null)) return;
      if ((await trialAvailable()) && live) setState("offer");
    })();
    return () => {
      live = false;
    };
  }, []);

  if (state === "hidden") return null;

  return (
    <View style={{ padding: space.lg, gap: space.sm, borderRadius: radius.card, backgroundColor: c.backgroundElement, borderWidth: HAIRLINE, borderColor: c.border }}>
      {state === "done" ? (
        <Text variant="body">You've got Duro! Pro for 7 days: 150 messages with Durobot, Surprise mode, and lists and alerts for your starred places. Nothing to pay and nothing to cancel.</Text>
      ) : (
        <>
          <Text variant="headline">Try Duro! Pro free for 7 days</Text>
          <Text variant="subheadline" tone="secondary">
            Get 150 messages with Durobot, send plans in Surprise mode, and get alerts for places you star. No card, nothing to cancel: it simply ends after a week.
          </Text>
          {state !== "offer" && state !== "busy" ? (
            <Text variant="footnote" style={{ color: c.danger }}>
              {state}
            </Text>
          ) : null}
          <Button
            title="Start my free week"
            icon="sparkles"
            loading={state === "busy"}
            onPress={async () => {
              setState("busy");
              const r = await startTrial();
              if (r.ok) {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setState("done");
                onStarted?.();
              } else setState(r.message ?? "That didn't work. Try again.");
            }}
          />
          <Button
            title="Not now"
            kind="plain"
            onPress={() => {
              void AsyncStorage.setItem(DISMISSED, "1").catch(() => undefined);
              setState("hidden");
            }}
          />
        </>
      )}
    </View>
  );
}
