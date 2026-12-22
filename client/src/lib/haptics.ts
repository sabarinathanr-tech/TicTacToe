import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export async function triggerTileHaptic(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(12);
    }
  } catch {
    // Ignore unsupported haptic environments
  }
}

export async function triggerOutcomeHaptic(outcome: 'win' | 'loss' | 'draw'): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (outcome === 'win') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (outcome === 'loss') {
        await Haptics.notification({ type: NotificationType.Error });
      } else {
        await Haptics.notification({ type: NotificationType.Warning });
      }
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(outcome === 'win' ? [25, 40, 45] : 30);
    }
  } catch {
    // Ignore unsupported haptic environments
  }
}
