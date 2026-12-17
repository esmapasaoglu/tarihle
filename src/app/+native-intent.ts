// Android's share sheet opens the app at tarihle://expo-sharing; send it to the share handler.
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    if (new URL(path).hostname === 'expo-sharing') return '/handle-share';
  } catch {
    // Not a full URL (an in-app path): leave it as it is.
  }
  return path;
}
