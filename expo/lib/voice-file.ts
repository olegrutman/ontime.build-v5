import { File } from "expo-file-system";

/** A finished recording as base64 with its kind, ready to send. */
export async function recordingData(uri: string): Promise<{ audio: string; type: string }> {
  return { audio: await new File(uri).base64(), type: "audio/mp4" };
}
