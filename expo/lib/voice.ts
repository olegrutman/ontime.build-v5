import { requireOptionalNativeModule } from "expo";
import type * as AudioModule from "expo-audio";
import type { RecordingOptions } from "expo-audio";
import { Platform } from "react-native";

// Ships in the app's native shell; a shell built before voice notes were added lacks it, and loading it there would crash at launch.
export const Audio: typeof AudioModule | null = Platform.OS === "web" || requireOptionalNativeModule("ExpoAudio") ? require("expo-audio") : null;

/** False in an installed app that was built before voice notes were added. */
export const voiceAvailable = !!Audio;

/** Speech-sized recording: mono AAC at 24 kbps, so three minutes still fits in one request. */
export const VOICE_OPTIONS: RecordingOptions = {
  extension: ".m4a",
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 24000,
  android: { outputFormat: "mpeg4", audioEncoder: "aac" },
  ios: { outputFormat: "aac ", audioQuality: 32 },
  web: { mimeType: "audio/webm", bitsPerSecond: 24000 },
};
