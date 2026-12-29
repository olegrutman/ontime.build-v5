import { requireOptionalNativeModule } from "expo";
import { File, Paths } from "expo-file-system";
import type * as SharingModule from "expo-sharing";

// Ships in the app's native shell; a shell built before it was added has none, and loading it there would crash at launch.
const Sharing: typeof SharingModule | null = requireOptionalNativeModule("ExpoSharing") ? require("expo-sharing") : null;

/** False in an installed app that was built before PDFs could be opened. */
export const pdfAvailable = !!Sharing;

/** Saves a PDF the server made to the phone's temporary files and opens the share sheet, where it can be viewed, sent or saved. */
export async function openPdf(fileName: string, base64: string): Promise<void> {
  if (!Sharing) throw new Error("Opening PDFs needs the latest version of the app.");
  const file = new File(Paths.cache, fileName.replace(/[^\w.\-]+/g, "_"));
  if (file.exists) file.delete();
  file.create();
  file.write(base64, { encoding: "base64" });
  await Sharing.shareAsync(file.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: fileName });
}
