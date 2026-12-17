import { extractTextFromImage, isSupported } from 'expo-text-extractor';

/** Reads the text in an image on the device. The image never leaves the phone. */
export async function readImageText(uri: string): Promise<string> {
  if (!isSupported) throw new Error('Bu cihazda görselden yazı okuma desteklenmiyor.');
  const lines = await extractTextFromImage(uri);
  return lines.join('\n').trim();
}
