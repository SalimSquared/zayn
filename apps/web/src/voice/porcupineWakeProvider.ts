import { PorcupineWorker } from "@picovoice/porcupine-web";
import { WebVoiceProcessor } from "@picovoice/web-voice-processor";
import { WakeProvider, WakeProviderOptions, WakeProviderStatus } from "./voicePresenceTypes";
import { getPorcupineCredentials, getKeywordModelUrl } from "../api/client";

export class PorcupineWakeProvider implements WakeProvider {
  name = "Porcupine Web";
  kind = "local_browser" as const;

  private porcupineWorker: PorcupineWorker | null = null;
  private options?: WakeProviderOptions;
  private isInitialized = false;

  async start(options: WakeProviderOptions): Promise<void> {
    this.options = options;
    this.updateStatus("initializing");

    try {
      const credentials = await getPorcupineCredentials();
      const modelUrl = getKeywordModelUrl(credentials.keyword_model_filename);

      this.porcupineWorker = await PorcupineWorker.create(
        credentials.access_key,
        { 
          publicPath: modelUrl, 
          label: credentials.keyword_model_filename.replace(".ppn", "") 
        },
        (detection: any) => {
          const index = typeof detection === 'number' ? detection : detection.index;
          if (index >= 0) {
            this.updateStatus("detected");
            options.onDetected({
              phrase: options.phrase,
              confidence: 1.0, 
              at: new Date().toISOString()
            });
          }
        },
        { sensitivity: credentials.sensitivity } as any
      );

      await WebVoiceProcessor.subscribe(this.porcupineWorker);
      
      this.isInitialized = true;
      this.updateStatus("listening");
      console.log("Porcupine Web initialized and listening.");

    } catch (err) {
      console.error("Failed to start Porcupine provider", err);
      this.updateStatus("error");
      if (options.onError) {
        options.onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  }

  async stop(): Promise<void> {
    if (this.porcupineWorker) {
      try {
        await WebVoiceProcessor.unsubscribe(this.porcupineWorker);
      } catch (e) {
        // Already unsubscribed
      }
      await this.porcupineWorker.terminate();
      this.porcupineWorker = null;
    }
    this.isInitialized = false;
    this.updateStatus("stopped");
  }

  async pause(): Promise<void> {
    if (this.isInitialized && this.porcupineWorker) {
      await WebVoiceProcessor.unsubscribe(this.porcupineWorker);
      this.updateStatus("paused");
    }
  }

  async resume(): Promise<void> {
    if (this.isInitialized && this.porcupineWorker) {
      await WebVoiceProcessor.subscribe(this.porcupineWorker);
      this.updateStatus("listening");
    }
  }

  private updateStatus(newStatus: WakeProviderStatus) {
    if (this.options?.onStatus) {
      this.options.onStatus(newStatus);
    }
  }
}

