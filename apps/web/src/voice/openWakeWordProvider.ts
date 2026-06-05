import { startOpenWakeWordProvider, stopOpenWakeWordProvider } from "../api/client";
import type { WakeProvider, WakeProviderOptions, WakeProviderStatus } from "./voicePresenceTypes";

export class OpenWakeWordLocalProvider implements WakeProvider {
  name = "openWakeWord Local";
  kind = "local_python" as const;

  private options?: WakeProviderOptions;

  async start(options: WakeProviderOptions): Promise<void> {
    this.options = options;
    this.updateStatus("initializing");

    try {
      const result = await startOpenWakeWordProvider();
      if (result.status === "listening") {
        this.updateStatus("listening");
        return;
      }
      this.updateStatus("unavailable");
    } catch (error) {
      this.updateStatus("error");
      options.onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  }

  async stop(): Promise<void> {
    try {
      await stopOpenWakeWordProvider();
    } finally {
      this.updateStatus("stopped");
      this.options = undefined;
    }
  }

  async pause(): Promise<void> {
    this.updateStatus("paused");
  }

  async resume(): Promise<void> {
    this.updateStatus("unavailable");
  }

  private updateStatus(status: WakeProviderStatus) {
    this.options?.onStatus?.(status);
  }
}
