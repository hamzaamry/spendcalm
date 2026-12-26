import { useRef } from 'react';
import { Pressable, type PressableProps } from 'react-native';

/** Ignore taps while the previous one is still saving, so money isn't recorded twice. */
export function useOnce(fn: () => unknown) {
  const busy = useRef(false);
  return async () => {
    if (busy.current) return;
    busy.current = true;
    // failed writes were already shown to the user by the action itself
    try { await fn(); } catch (e) { console.warn(e); } finally { busy.current = false; }
  };
}

export function OncePressable({ onPress, ...p }: Omit<PressableProps, 'onPress'> & { onPress: () => unknown }) {
  return <Pressable {...p} onPress={useOnce(onPress)} />;
}
