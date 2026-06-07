import type { WakeStatusResponse, LocalSettings } from "../types";

export type SetupStepStatus = "complete" | "missing" | "warning" | "error" | "future";

export interface SetupStep {
  id: string;
  status: SetupStepStatus;
  label: string;
  detail: string;
  actionLabel?: string;
}

export interface VoiceSetupStatus {
  isReady: boolean;
  steps: SetupStep[];
}

export function getVoiceSetupStatus(
  settings: LocalSettings | null,
  wakeStatus: WakeStatusResponse | null
): VoiceSetupStatus {
  const steps: SetupStep[] = [];
  const vp = settings?.voice_presence;
  const oww = wakeStatus?.openwakeword;

  // 1. Provider
  const providerStep: SetupStep = {
    id: "provider",
    status: vp?.wake_provider && vp.wake_provider !== "manual_test" ? "complete" : "warning",
    label: "Wake Provider",
    detail: vp?.wake_provider === "openwakeword_local" 
      ? "openWakeWord Local selected" 
      : vp?.wake_provider === "porcupine_web"
      ? "Porcupine Web selected"
      : "Manual Test Provider only",
    actionLabel: "Change Provider"
  };
  steps.push(providerStep);

  if (vp?.wake_provider === "openwakeword_local") {
    // 2. Dependencies
    const depStep: SetupStep = {
      id: "dependencies",
      status: oww?.dependency_status?.openwakeword ? "complete" : "error",
      label: "Python Dependencies",
      detail: oww?.dependency_status?.openwakeword 
        ? "openWakeWord & ONNX ready" 
        : "Missing Python dependencies",
    };
    steps.push(depStep);

    // 3. Runtime Models
    const runtimeStep: SetupStep = {
      id: "runtime_models",
      status: oww?.runtime_models_configured ? "complete" : "error",
      label: "Runtime Models",
      // TODO: SIMP-3: Use human-readable "Local hearing setup needed" instead of filename jargon.
      detail: oww?.runtime_models_configured 
        ? "Base models installed" 
        : "melspectrogram or embedding missing",
      actionLabel: oww?.runtime_models_configured ? "Manage" : "Upload Models"
    };
    steps.push(runtimeStep);

    // 4. Wake Model
    const wakeModelStep: SetupStep = {
      id: "wake_model",
      status: oww?.model_configured ? (oww.model_label?.toLowerCase().includes("zayn") ? "complete" : "warning") : "error",
      label: "Wake Model",
      detail: oww?.model_configured 
        ? `Model: ${oww.model_label}` 
        : "No wake model uploaded",
      actionLabel: "Change Model"
    };
    steps.push(wakeModelStep);

    // 5. Microphone
    const micStep: SetupStep = {
      id: "microphone",
      status: vp.openwakeword?.selected_input_device_index !== undefined && vp.openwakeword.selected_input_device_index >= 0 ? "complete" : "warning",
      label: "Worker Microphone",
      detail: vp.openwakeword?.selected_input_device_label 
        ? `Using: ${vp.openwakeword.selected_input_device_label}` 
        : "Using system default",
      actionLabel: "Choose Mic"
    };
    steps.push(micStep);

    // 6. Calibration
    const calScore = oww?.max_score || 0;
    const calStep: SetupStep = {
      id: "calibration",
      status: oww?.ready && calScore > 0 ? "complete" : "warning",
      label: "Calibration",
      detail: calScore > 0 
        ? `Tested (Max score: ${calScore.toFixed(2)})` 
        : "Calibration not tested yet",
      actionLabel: "Start Test"
    };
    steps.push(calStep);
  } else if (vp?.wake_provider === "porcupine_web") {
    const porcReady = wakeStatus?.porcupine?.access_key_configured && wakeStatus?.porcupine?.keyword_model_configured;
    const porcStep: SetupStep = {
      id: "porcupine_setup",
      status: porcReady ? "complete" : "error",
      label: "Porcupine Setup",
      detail: porcReady ? "Configured" : "Needs Key & Model",
      actionLabel: "Configure"
    };
    steps.push(porcStep);
  }

  const porcReady = !!(wakeStatus?.porcupine?.access_key_configured && wakeStatus?.porcupine?.keyword_model_configured);
  const isReady = steps.every(s => s.status === "complete" || s.status === "warning") && !!(oww?.ready || porcReady);

  return { isReady, steps };
}
