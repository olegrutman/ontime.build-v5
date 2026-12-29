import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { getFieldReportVoiceNote, saveFieldReportVoiceNote } from "@/lib/api.gen";
import { clock, type FieldReport, recordingProblem, recordingText, VOICE_MAX_SECONDS } from "@/lib/field-reports";
import { success } from "@/lib/haptics";
import { decisionFailure } from "@/lib/order-failure";
import { useThemeColors } from "@/lib/theme";
import { Audio, VOICE_OPTIONS } from "@/lib/voice";
import { recordingData } from "@/lib/voice-file";

const mono = { fontVariant: ["tabular-nums" as const] };

function Busy({ label }: { label: string }) {
  const colors = useThemeColors();
  return (
    <View accessibilityLabel={label} className="min-h-[44px] flex-row items-center justify-center gap-stack">
      <ActivityIndicator color={colors.mutedForeground} />
      <Text className="flex-1 text-muted-foreground">{label}</Text>
    </View>
  );
}

function Problem({ children }: { children: string }) {
  return (
    <Text accessibilityRole="alert" className="text-[15px] leading-[20px] text-destructive">
      {children}
    </Text>
  );
}

/** Plays a loaded voice note: Play / Pause and the time so far. Only rendered when the sound module is in the app. */
function Playing({ url, audio }: { url: string; audio: NonNullable<typeof Audio> }) {
  const player = audio.useAudioPlayer(url);
  const status = audio.useAudioPlayerStatus(player);
  const started = useRef(false);
  useEffect(() => {
    if (!status.isLoaded || started.current) return;
    started.current = true;
    void audio.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
    player.play();
  }, [audio, player, status.isLoaded]);
  useEffect(() => {
    if (!status.didJustFinish) return;
    player.pause();
    void player.seekTo(0).catch(() => {});
  }, [player, status.didJustFinish]);
  if (status.error) return <Problem>The voice note couldn't be played. Try again.</Problem>;
  if (!status.isLoaded) return <Busy label="Loading the voice note…" />;
  return (
    <View className="flex-row items-center gap-stack">
      <Button variant="tinted" className="min-w-[96px]" accessibilityLabel={status.playing ? "Pause voice note" : "Play voice note"} onPress={() => (status.playing ? player.pause() : player.play())}>
        {status.playing ? "Pause" : "Play"}
      </Button>
      <Text className="flex-1 font-mono text-[15px] leading-[20px] text-muted-foreground" style={mono}>
        {Number.isFinite(status.duration) && status.duration > 0 ? `${clock(status.currentTime)} / ${clock(status.duration)}` : clock(status.currentTime)}
      </Text>
    </View>
  );
}

/** "Play voice note": asks for a short-lived link, then plays it here; an app without the sound module opens it in the browser. */
export function VoiceNotePlayer({ reportId }: { reportId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A re-recorded note gets a new link.
  useEffect(() => setUrl(null), [reportId]);
  const open = async () => {
    if (loading) return;
    setLoading(true);
    setProblem(null);
    try {
      const link = await getFieldReportVoiceNote({ id: reportId });
      if (Audio) setUrl(link.url);
      else void WebBrowser.openBrowserAsync(link.url);
    } catch (error) {
      setProblem(decisionFailure(error, "The voice note couldn't be opened. Check your connection and try again."));
    } finally {
      setLoading(false);
    }
  };
  return (
    <View className="gap-inline">
      {url && Audio ? (
        <Playing url={url} audio={Audio} />
      ) : loading ? (
        <Busy label="Opening the voice note…" />
      ) : (
        <View className="flex-row">
          <Button variant="tinted" onPress={() => void open()}>
            Play voice note
          </Button>
        </View>
      )}
      {problem ? <Problem>{problem}</Problem> : null}
    </View>
  );
}

function Recorder({ reportId, hasNote, audio, onSaved, onBusy }: { reportId: string; hasNote: boolean; audio: NonNullable<typeof Audio>; onSaved: (report: FieldReport) => void; onBusy: (busy: boolean) => void }) {
  const toast = useToast();
  const recorder = audio.useAudioRecorder(VOICE_OPTIONS);
  const state = audio.useAudioRecorderState(recorder, 500);
  const [phase, setPhase] = useState<"idle" | "starting" | "recording" | "saving">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const seconds = state.durationMillis / 1000;
  useEffect(() => onBusy(phase !== "idle"), [onBusy, phase]);

  const start = async () => {
    if (phase !== "idle") return;
    setProblem(null);
    setPhase("starting");
    try {
      const access = await audio.requestRecordingPermissionsAsync();
      if (!access.granted) {
        setPhase("idle");
        return setProblem("Microphone access is off for Ontime.Build. Turn it on in your phone's Settings, or type your update.");
      }
      await audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setPhase("recording");
    } catch {
      setPhase("idle");
      setProblem("The microphone couldn't be started. Try again, or type your update.");
    }
  };

  const finish = async (keep: boolean) => {
    if (phase !== "recording") return;
    setPhase("saving");
    try {
      await recorder.stop();
      void audio.setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (!keep) return;
      const uri = recorder.uri;
      if (!uri) return setProblem("Nothing was recorded. Try again.");
      const data = await recordingData(uri);
      const tooLong = recordingProblem(data.audio);
      if (tooLong) return setProblem(tooLong);
      onSaved(await saveFieldReportVoiceNote({ id: reportId, ...data }));
      success();
      toast.show({ message: "Voice note saved", symbol: "checkmark" });
    } catch (error) {
      setProblem(decisionFailure(error, "The voice note wasn't saved. Check your connection and record it again."));
    } finally {
      setPhase("idle");
    }
  };

  // The limit keeps a recording small enough to send; it saves what was said so far.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (phase === "recording" && seconds >= VOICE_MAX_SECONDS) void finishRef.current(true);
  }, [phase, seconds]);

  return (
    <View className="gap-inline">
      {phase === "recording" ? (
        <View className="gap-stack rounded-card bg-card p-inset">
          <View className="flex-row items-center gap-stack">
            <View className="h-[12px] w-[12px] rounded-full bg-destructive" />
            <Text accessibilityLiveRegion="polite" className="flex-1 font-mono text-[15px] leading-[20px]" style={mono}>
              {recordingText(seconds)}
            </Text>
          </View>
          {hasNote ? <Text variant="caption">Stopping replaces the voice note you already saved. Discard keeps it.</Text> : null}
          <View className="flex-row items-center gap-stack">
            <Button variant="ghost" className="min-w-[96px]" onPress={() => void finish(false)}>
              Discard
            </Button>
            <Button variant="default" className="flex-1" onPress={() => void finish(true)}>
              Stop recording
            </Button>
          </View>
        </View>
      ) : phase === "saving" ? (
        <Busy label="Saving the voice note…" />
      ) : phase === "starting" ? (
        <Busy label="Starting the microphone…" />
      ) : (
        <Button variant="tinted" onPress={() => void start()}>
          {hasNote ? "Re-record voice note" : "Record voice note"}
        </Button>
      )}
      {problem ? <Problem>{problem}</Problem> : null}
    </View>
  );
}

/** A draft's voice note: record one (or record over it), and listen to the one attached. */
export function VoiceNoteRecorder({ reportId, hasNote, onSaved, onBusy }: { reportId: string; hasNote: boolean; onSaved: (report: FieldReport) => void; onBusy: (busy: boolean) => void }) {
  return (
    <View className="gap-stack">
      {Audio ? (
        <Recorder reportId={reportId} hasNote={hasNote} audio={Audio} onSaved={onSaved} onBusy={onBusy} />
      ) : (
        <View className="gap-inline">
          <Button variant="tinted" disabled accessibilityState={{ disabled: true }} className="opacity-50">
            Record voice note
          </Button>
          <Text variant="caption">Voice notes need the latest version of the app. Update Ontime.Build, or record on the website.</Text>
        </View>
      )}
    </View>
  );
}
