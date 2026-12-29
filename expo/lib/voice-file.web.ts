/** A finished recording as base64 with its kind, ready to send. In a browser the recording is a blob link. */
export async function recordingData(uri: string): Promise<{ audio: string; type: string }> {
  const blob = await (await fetch(uri)).blob();
  const text = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The recording couldn't be read."));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
  return { audio: text.replace(/^data:[^,]*,/, ""), type: blob.type || "audio/webm" };
}
