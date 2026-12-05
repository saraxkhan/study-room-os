export function triggerHaptic(style: 'light' | 'medium' = 'light'): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(style === 'medium' ? 24 : 10);
  } catch {
    // ignore unsupported browsers
  }
}
