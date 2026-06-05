import { WakeProvider } from "./voicePresenceTypes";
import { ManualWakeTestProvider } from "./manualWakeProvider";
import { PorcupineWakeProvider } from "./porcupineWakeProvider";
import type { LocalSettings } from "../types";

export type WakeProviderConfig = {
  providerId: string;
  settings: LocalSettings | null;
  deviceId?: string;
  wakePhrase: string;
};

export function createWakeProvider(config: WakeProviderConfig): WakeProvider {
  const { providerId } = config;

  if (providerId === "porcupine_web") {
    return new PorcupineWakeProvider();
  }

  // Default to manual test
  return new ManualWakeTestProvider();
}
