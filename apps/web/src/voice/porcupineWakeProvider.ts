import { PorcupineWorker } from "@picovoice/porcupine-web";
import { WakeProvider, WakeProviderOptions, WakeProviderStatus } from "./voicePresenceTypes";

export class PorcupineWakeProvider implements WakeProvider {
  name = "Porcupine Web";
  kind = "local_browser" as const;

  private porcupineWorker: PorcupineWorker | null = null;
  private options?: WakeProviderOptions;

  async start(options: WakeProviderOptions): Promise<void> {
    this.options = options;
    this.updateStatus("initializing");

    try {
      this.updateStatus("unavailable");
      console.warn("PorcupineWakeProvider requires explicit AccessKey and Model configuration.");
      
    } catch (err) {
      this.updateStatus("error");
      if (options.onError) {
        options.onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  async stop(): Promise<void> {
    if (this.porcupineWorker) {
      await this.porcupineWorker.terminate();
      this.porcupineWorker = null;
    }
    this.updateStatus("stopped");
  }

  async pause(): Promise<void> {
    this.updateStatus("paused");
  }

  async resume(): Promise<void> {
    this.updateStatus("listening");
  }

  private updateStatus(newStatus: WakeProviderStatus) {
    if (this.options?.onStatus) {
      this.options.onStatus(newStatus);
    }
  }
}

