import { requireOptionalNativeModule } from "expo";
import type * as ManipulatorModule from "expo-image-manipulator";
import type * as PickerModule from "expo-image-picker";
import { Platform } from "react-native";

import { PHOTO_ATTEMPTS, PHOTO_BATCH_LIMIT, PHOTO_MAX_CHARS, photoResize } from "./field-reports";

// Both ship in the app's native shell; a shell built before they were added has neither, and loading them there would crash at launch.
const Picker: typeof PickerModule | null = Platform.OS === "web" || requireOptionalNativeModule("ExponentImagePicker") ? require("expo-image-picker") : null;
const Manipulator: typeof ManipulatorModule | null = Platform.OS === "web" || requireOptionalNativeModule("ExpoImageManipulator") ? require("expo-image-manipulator") : null;

/** False in an installed app that was built before photos were added. */
export const photosAvailable = !!Picker && !!Manipulator;

export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}

export type Picked = { photos: PickedPhoto[]; problem: string | null };

/** Opens the camera for one photo, or the photo library for several. An empty list with no problem means the person backed out. */
export async function pickPhotos(from: "camera" | "library"): Promise<Picked> {
  if (!Picker) return { photos: [], problem: "Photos need the latest version of the app." };
  if (from === "camera") {
    const access = await Picker.requestCameraPermissionsAsync();
    if (!access.granted) return { photos: [], problem: "Camera access is off for Ontime.Build. Turn it on in your phone's Settings, or choose photos you already took." };
  }
  const options = { mediaTypes: ["images" as const], quality: 0.8 };
  const result = from === "camera" ? await Picker.launchCameraAsync(options) : await Picker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: true, selectionLimit: PHOTO_BATCH_LIMIT });
  if (result.canceled) return { photos: [], problem: null };
  return { photos: result.assets.slice(0, PHOTO_BATCH_LIMIT).map((asset) => ({ uri: asset.uri, width: asset.width, height: asset.height })), problem: null };
}

/** Shrinks a photo until it sends quickly from a jobsite and fits in one request, and returns it as base64 JPEG data. */
export async function preparePhoto(photo: PickedPhoto): Promise<string> {
  if (!Manipulator) throw new Error("Photos need the latest version of the app.");
  for (const attempt of PHOTO_ATTEMPTS) {
    const context = Manipulator.ImageManipulator.manipulate(photo.uri);
    const size = photoResize(photo.width, photo.height, attempt.edge);
    if (size) context.resize(size);
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ compress: attempt.compress, format: Manipulator.SaveFormat.JPEG, base64: true });
    const data = (saved.base64 ?? "").replace(/^data:[^,]*,/, "");
    if (!data) throw new Error("The photo couldn't be read.");
    if (data.length <= PHOTO_MAX_CHARS) return data;
  }
  throw new Error("The photo is too large to send.");
}
