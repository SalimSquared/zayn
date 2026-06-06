import {
  getOpenWakeWordStatus,
  pauseOpenWakeWordProvider,
  resumeOpenWakeWordProvider,
  startOpenWakeWordProvider,
  stopOpenWakeWordProvider,
  showMainWindow,
} from "../api/client";
import type { WakeProvider, WakeProviderOptions, WakeProviderStatus } from "./voicePresenceTypes";

export class OpenWakeWordLocalProvider implements WakeProvider {
  name = "openWakeWord Local";
  kind = "local_python" as const;

  private options?: WakeProviderOptions;
  private pollId: number | null = null;
  private isPaused = false;

  async start(options: WakeProviderOptions): Promise<void> {
    this.options = options;
    this.isPaused = false;
    this.updateStatus("initializing");

    try {
      const result = await startOpenWakeWordProvider();
      if (result.status === "listening") {
        this.updateStatus("listening");
        this.startPolling();
        return;
      }
      this.updateStatus("unavailable");
    } catch (error) {
      this.updateStatus("error");
      options.onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  }

  async stop(): Promise<void> {
    this.stopPolling();
    this.isPaused = false;
    try {
      await stopOpenWakeWordProvider();
    } finally {
      this.updateStatus("stopped");
      this.options = undefined;
    }
  }

  async pause(): Promise<void> {
    this.isPaused = true;
    try {
      await pauseOpenWakeWordProvider();
    } finally {
      this.updateStatus("paused");
    }
  }

  async resume(): Promise<void> {
    this.isPaused = false;
    try {
      const result = await resumeOpenWakeWordProvider();
      if (result.status === "listening") {
        this.updateStatus("listening");
        this.startPolling();
        return;
      }
      this.updateStatus("unavailable");
    } catch {
      this.updateStatus("error");
    }
  }

  private updateStatus(status: WakeProviderStatus) {
    this.options?.onStatus?.(status);
  }

  private startPolling() {
    this.stopPolling();
    this.pollId = window.setInterval(async () => {
      if (this.isPaused) return;

      try {
        const status = await getOpenWakeWordStatus();
        
        if (status.status === "detected") {
          // Detected! Focus the app if hidden
          showMainWindow().catch(console.error);
          
          this.updateStatus("detected");
          this.options?.onDetected({
            phrase: status.model_label || this.options.phrase || "hey zayn",
            at: status.last_detection_at || new Date().toISOString(),
          });
        } else if (status.listening) {
          this.updateStatus("listening");
        } else if (!status.ready) {
          this.stopPolling();
          this.updateStatus("unavailable");
        } else {
          this.updateStatus("idle");
        }
      } catch {
        this.stopPolling();
        this.updateStatus("error");
      }
    }, 250);
  }

  private stopPolling() {
    if (this.pollId !== null) {
      window.clearInterval(this.pollId);
      this.pollId = null;
    }
  }
}
