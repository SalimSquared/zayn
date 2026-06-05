import { WakeProvider, WakeProviderOptions, WakeProviderStatus } from "./voicePresenceTypes";

export class ManualWakeTestProvider implements WakeProvider {
  name = "Manual Test Wake Provider";
  kind = "manual_test" as const;
  
  private options?: WakeProviderOptions;
  private status: WakeProviderStatus = "idle";
  
  async start(options: WakeProviderOptions): Promise<void> {
    this.options = options;
    this.updateStatus("initializing");
    
    // Simulate some async initialization
    await new Promise(resolve => setTimeout(resolve, 300));
    
    this.updateStatus("listening");
  }

  async stop(): Promise<void> {
    this.updateStatus("stopped");
    this.options = undefined;
  }

  async pause(): Promise<void> {
    if (this.status === "listening") {
      this.updateStatus("paused");
    }
  }

  async resume(): Promise<void> {
    if (this.status === "paused") {
      this.updateStatus("listening");
    }
  }

  // Developer-facing method to simulate wake
  triggerWake() {
    if (this.status !== "listening") return;
    
    if (this.options) {
      this.updateStatus("detected");
      this.options.onDetected({
        phrase: this.options.phrase,
        confidence: 0.99,
        at: new Date().toISOString()
      });
      
      // Auto-resume listening after a short delay, simulating engine behavior
      setTimeout(() => {
        if (this.status === "detected") {
          this.updateStatus("listening");
        }
      }, 1000);
    }
  }

  private updateStatus(newStatus: WakeProviderStatus) {
    this.status = newStatus;
    if (this.options?.onStatus) {
      this.options.onStatus(newStatus);
    }
  }
}

// Export a singleton instance for dev testing
export const manualWakeTestProvider = new ManualWakeTestProvider();
