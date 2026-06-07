// The application settings modal — LLM provider, the Docling worker path,
// and Markdown / Obsidian export options. Local-first; everything is stored
// in the backend settings file.

import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import type {
  LocalSettings,
  LearningProfileId,
  LearningProfilesStatusResponse,
  PersonalContextStatusResponse,
  AppleStatusResponse,
  TtsDiagnosticEntry,
  ModelRolesStatusResponse,
  TtsStatusResponse,
  VoiceStatusResponse,
  ZaynActionHistoryRecord,
  ZaynActionPermissionSettings,
  ZaynLockedActionRule,
} from "../types";
import type { SettingsTarget } from "../assistant/actionTypes";
import {
  ApiError,
  getSettings,
  getLearningProfilesStatus,
  getPersonalContextStatus,
  getAppleStatus,
  getModelRolesStatus,
  getTtsStatus,
  getVoiceStatus,
  getWakeStatus,
  getActionHistory,
  updateActionPermissions,
  clearActionHistory,
  runTtsBenchmark,
  updateSettings,
  updateLearningProfilesSettings,
  updatePersonalContextSettings,
  cleanupGeneratedObsidian,
  testExportPath,
  uploadOWWRuntimeModel,
  uploadOWWWakeModel,
  startOpenWakeWordCalibration,
  resetOpenWakeWordCalibration,
  stopOpenWakeWordProvider,
  setGlobalWakeEnabled,
  enableStartAtLogin,
  disableStartAtLogin,
  isStartAtLoginEnabled,
  testLlmSettings,
  testDoclingSettings,
  testMistralOcrSettings,
  showMainWindow,
  testKnowledgeWeavingSettings,
  getOpenWakeWordDevices,
} from "../api/client";
import { messageOf } from "../format";
import { useAudioInputDevices } from "../voice/useAudioInputDevices";
import { getVoiceSetupStatus } from "../voice/voiceSetupStatus";
import { useVoicePresenceSpeech } from "../voice/useVoicePresenceSpeech";
import type { WakeStatusResponse } from "../types";
import type { BackgroundWakeDiagnostics } from "../voice/voicePresenceTypes";

interface AppSettingsModalProps {
  isOpen: boolean;
  targetSection?: SettingsTarget | null;
  onClose: () => void;
  latestTtsDiagnostic: TtsDiagnosticEntry | null;
  ttsDiagnosticsHistory: TtsDiagnosticEntry[];
  wakePresence?: {
    diagnostics: BackgroundWakeDiagnostics;
    setupStatus: { isReady: boolean; steps: any[] };
  };
  onSimulateWake?: () => void;
}

type ModelOption = {
  id: string;
  name: string;
};

type ProviderOption = {
  id: string;
  name: string;
  baseUrl: string;
  models: ModelOption[];
};

const PROVIDERS: ProviderOption[] = [
  {
    id: "anthropic",
    name: "Claude (Anthropic)",
    baseUrl: "https://api.anthropic.com/v1",
    models: [],
  },
  {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    models: [],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    models: [],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    models: [],
  },
  { id: "custom", name: "Custom / OpenAI-compatible", baseUrl: "", models: [] },
];

function findProvider(providerId: string): ProviderOption | undefined {
  return PROVIDERS.find((p) => p.id === providerId);
}

function resolveProviderId(providerId: string): string {
  return findProvider(providerId) ? providerId : "custom";
}

function applyProviderDefaults(
  llm: LocalSettings["llm"],
  providerId: string,
): LocalSettings["llm"] {
  const provider = findProvider(providerId);
  if (!provider || provider.id === "custom") {
    return { ...llm, provider: "custom" };
  }
  if (provider.models.length === 0) {
    return { ...llm, provider: provider.id, base_url: provider.baseUrl };
  }
  const modelStillValid = provider.models.some((m) => m.id === llm.model);
  const model = modelStillValid ? llm.model : (provider.models[0]?.id ?? "");
  return { ...llm, provider: provider.id, base_url: provider.baseUrl, model };
}

function llmErrorText(error: unknown): string {
  if (error instanceof ApiError && error.detail && typeof error.detail === "object") {
    const detail = error.detail as Record<string, unknown>;
    return [
      detail.message,
      detail.provider_error,
      detail.hint,
    ].filter(Boolean).join(" ");
  }
  return messageOf(error);
}

function ms(value: number | null | undefined): string {
  if (value === null || value === undefined) return "n/a";
  return `${Math.round(value)} ms`;
}

function diagnosticToText(entry: TtsDiagnosticEntry): string {
  const timings = entry.timings;
  return [
    "Zayn TTS Diagnostics",
    `Timestamp: ${entry.timestamp}`,
    `Source: ${entry.source}`,
    `Document: ${entry.document_id ?? "n/a"}`,
    `Segment: ${entry.segment_id ?? "n/a"}`,
    `Cached: ${entry.cached ? "hit" : "miss"}`,
    `Provider: ${timings.provider ?? "n/a"}`,
    `Voice: ${timings.voice ?? "n/a"}`,
    `Configured device: ${timings.configured_device}`,
    `Resolved device: ${timings.resolved_device}`,
    `Model: ${timings.model_class}`,
    `Language: ${timings.language}`,
    `Text chars: ${timings.text_chars}`,
    `Model load ms: ${timings.model_load_ms}`,
    `Generation ms: ${timings.generation_ms}`,
    `Save ms: ${timings.save_ms}`,
    `Total ms: ${timings.total_ms}`,
    `Audio duration ms: ${timings.audio_duration_ms ?? "n/a"}`,
    `Real-time factor: ${timings.real_time_factor ?? "n/a"}`,
  ].join("\n");
}

export function AppSettingsModal({
  isOpen,
  targetSection,
  onClose,
  latestTtsDiagnostic,
  ttsDiagnosticsHistory,
  wakePresence,
  onSimulateWake,
}: AppSettingsModalProps) {
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [testLlmResult, setTestLlmResult] = useState<string | null>(null);
  const [llmErrorDetails, setLlmErrorDetails] = useState<string | null>(null);
  const [testDoclingResult, setTestDoclingResult] = useState<string | null>(null);
  const [testMistralResult, setTestMistralResult] = useState<string | null>(null);
  const [testWeavingResult, setTestWeavingResult] = useState<string | null>(null);
  const [testTtsResult, setTestTtsResult] = useState<string | null>(null);
  const [testExportResult, setTestExportResult] = useState<string | null>(null);
  const [obsidianCleanupResult, setObsidianCleanupResult] = useState<string | null>(null);
  const [ttsStatus, setTtsStatus] = useState<TtsStatusResponse | null>(null);
  const [autostartEnabled, setAutostartEnabled] = useState<boolean | null>(null);

  const [voiceInputStatus, setVoiceInputStatus] = useState<VoiceStatusResponse | null>(null);
  const [wakeStatus, setWakeStatus] = useState<WakeStatusResponse | null>(null);
  const [modelRolesStatus, setModelRolesStatus] = useState<ModelRolesStatusResponse | null>(null);
  const [learningProfileStatus, setLearningProfileStatus] = useState<LearningProfilesStatusResponse | null>(null);
  const [personalContextStatus, setPersonalContextStatus] = useState<PersonalContextStatusResponse | null>(null);
  const [appleStatus, setAppleStatus] = useState<AppleStatusResponse | null>(null);
  const [actionHistory, setActionHistory] = useState<ZaynActionHistoryRecord[]>([]);
  const [actionPermissions, setActionPermissions] = useState<ZaynActionPermissionSettings | null>(null);
  const [lockedActionRules, setLockedActionRules] = useState<ZaynLockedActionRule[]>([]);
  const [actionSettingsMessage, setActionSettingsMessage] = useState<string | null>(null);
  const [learningProfileMessage, setLearningProfileMessage] = useState<string | null>(null);
  const [personalContextMessage, setPersonalContextMessage] = useState<string | null>(null);
  const [ttsStatusMessage, setTtsStatusMessage] = useState<string | null>(null);
  const [speechPlaybackStatus, setSpeechPlaybackStatus] = useState<string | null>(null);
  const [isRefreshingTtsStatus, setIsRefreshingTtsStatus] = useState(false);
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [benchmarkDiagnostic, setBenchmarkDiagnostic] = useState<TtsDiagnosticEntry | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  const { devices, permissionState, requestMicPermission, refreshDevices } = useAudioInputDevices();
  const speech = useVoicePresenceSpeech({
    onSpeechStart: () => setSpeechPlaybackStatus("Speaking test audio..."),
    onSpeechEnd: () => setSpeechPlaybackStatus("Speech playback completed."),
    onSpeechInterrupted: () => setSpeechPlaybackStatus("Speech playback stopped."),
    onError: (error) => setSpeechPlaybackStatus(`Speech playback error: ${error.message}`),
  });

  const setupStatus = getVoiceSetupStatus(settings, wakeStatus);

  useEffect(() => {
    if (isOpen) {
      loadSettings();
      void handleRefreshLearningProfiles();
      void handleRefreshPersonalContext();
      void handleRefreshAppleStatus();
      void handleRefreshTtsStatus();
      void handleRefreshVoiceInputStatus();
      void handleRefreshWakeStatus();
      void handleRefreshOWWDevices();
      void handleRefreshModelRoles();
      void handleRefreshActionHistory();
      isStartAtLoginEnabled().then(setAutostartEnabled).catch(console.error);
    } else {
      setTestLlmResult(null);
      setLlmErrorDetails(null);
      setTestDoclingResult(null);
      setTestMistralResult(null);
      setTestWeavingResult(null);
      setTestTtsResult(null);
      setTestExportResult(null);
      setObsidianCleanupResult(null);
      setTtsStatus(null);
      setVoiceInputStatus(null);
      setWakeStatus(null);
      setModelRolesStatus(null);
      setLearningProfileStatus(null);
      setPersonalContextStatus(null);
      setAppleStatus(null);
      setActionHistory([]);
      setActionPermissions(null);
      setLockedActionRules([]);
      setActionSettingsMessage(null);
      setLearningProfileMessage(null);
      setPersonalContextMessage(null);
      setTtsStatusMessage(null);
      setSpeechPlaybackStatus(null);
      setBenchmarkDiagnostic(null);
      setCopyMessage(null);
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !targetSection || !settings) return;
    const timer = window.setTimeout(() => {
      const target = document.querySelector(
        `[data-settings-section~="${targetSection}"]`,
      );
      target?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isOpen, targetSection, settings]);

  async function loadSettings() {
    try {
      const data = await getSettings();
      const providerId = resolveProviderId(data.llm.provider);
      data.llm = applyProviderDefaults(data.llm, providerId);
      setSettings(data);
    } catch (err) {
      setError("Failed to load settings: " + messageOf(err));
    }
  }

  async function handleRefreshModelRoles() {
    try {
      setModelRolesStatus(await getModelRolesStatus());
    } catch (err) {
      setError("Failed to load model roles: " + messageOf(err));
    }
  }

  async function handleRefreshVoiceInputStatus() {
    try {
      setVoiceInputStatus(await getVoiceStatus());
    } catch (err) {
      setTtsStatusMessage("Failed to load voice input status: " + messageOf(err));
    }
  }

  async function handleRefreshWakeStatus() {
    try {
      setWakeStatus(await getWakeStatus());
    } catch (err) {
      setTtsStatusMessage("Failed to load wake provider status: " + messageOf(err));
    }
  }

  async function handleRefreshOWWDevices() {
    try {
      const list = await getOpenWakeWordDevices();
      // owwDevices no longer in state to save tokens, but we could add it back if needed for selection.
      console.log("OWW Devices:", list);
    } catch (err) {
      console.error("Failed to refresh OWW devices", err);
    }
  }

  async function handleRefreshActionHistory() {
    try {
      const response = await getActionHistory(30);
      setActionHistory(response.records);
      setActionPermissions(response.permissions);
      setLockedActionRules(response.locked_rules);
      setActionSettingsMessage(null);
    } catch (err) {
      setActionSettingsMessage("Failed to load action history: " + messageOf(err));
    }
  }

  async function handleUpdateActionPermission(
    key: keyof ZaynActionPermissionSettings,
    value: boolean,
  ) {
    try {
      const response = await updateActionPermissions({ [key]: value });
      setActionPermissions(response.permissions);
      setLockedActionRules(response.locked_rules);
      setActionSettingsMessage("Action permissions saved.");
    } catch (err) {
      setActionSettingsMessage("Failed to save action permissions: " + messageOf(err));
    }
  }

  async function handleClearActionHistory() {
    if (!window.confirm("Clear local Zayn action history? Documents, tasks, notes, and settings are not affected.")) {
      return;
    }
    try {
      const response = await clearActionHistory();
      setActionHistory([]);
      setActionSettingsMessage(`Cleared ${response.cleared} action history record${response.cleared === 1 ? "" : "s"}.`);
    } catch (err) {
      setActionSettingsMessage("Failed to clear action history: " + messageOf(err));
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;

    setIsSaving(true);
    setError(null);
    setSuccess(null);

    const payload = JSON.parse(JSON.stringify(settings));
    payload.llm = applyProviderDefaults(
      payload.llm,
      resolveProviderId(payload.llm.provider),
    );
    delete payload.llm.api_key_configured;
    if (!payload.llm.api_key) delete payload.llm.api_key;
    if (payload.tts?.azure_speech) {
      delete payload.tts.azure_speech.api_key_configured;
      if (!payload.tts.azure_speech.api_key) delete payload.tts.azure_speech.api_key;
    }
    if (payload.tts?.cartesia) {
      delete payload.tts.cartesia.api_key_configured;
      if (!payload.tts.cartesia.api_key) delete payload.tts.cartesia.api_key;
    }
    if (payload.voice_input) {
      delete payload.voice_input.openai_transcription_api_key_configured;
      if (!payload.voice_input.openai_transcription_api_key) delete payload.voice_input.openai_transcription_api_key;
      
      if (payload.voice_input.cartesia) {
        delete payload.voice_input.cartesia.api_key_configured;
        if (!payload.voice_input.cartesia.api_key) delete payload.voice_input.cartesia.api_key;
      }

      payload.voice_input.voice_transcription_max_duration_seconds = Math.min(
        360,
        Math.max(1, Number(payload.voice_input.voice_transcription_max_duration_seconds) || 90),
      );
    }
    if (payload.mistral_ocr) {
      delete payload.mistral_ocr.api_key_configured;
      if (!payload.mistral_ocr.api_key) delete payload.mistral_ocr.api_key;
    }
    if (payload.knowledge_weaving) {
      delete payload.knowledge_weaving.deepseek_api_key_configured;
      if (!payload.knowledge_weaving.deepseek_api_key) delete payload.knowledge_weaving.deepseek_api_key;
    }

    try {
      const data = await updateSettings(payload);
      setSettings(data);
      void handleRefreshVoiceInputStatus();
      setSuccess("Settings saved.");
      setTimeout(() => setSuccess(null), 3000);
      onClose();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTestLlm() {
    try {
      setTestLlmResult("Testing…");
      setLlmErrorDetails(null);
      const res = await testLlmSettings();
      if (res.status === "ok") {
        setTestLlmResult(
          `Assistant ready (${res.provider}, ${res.model}) in ${res.response_time_ms ?? "?"} ms.`,
        );
      } else {
        const details = JSON.stringify(res, null, 2);
        setLlmErrorDetails(details);
        setTestLlmResult(
          [
            res.message ?? "Assistant connection failed.",
            res.provider_error,
            res.hint,
          ].filter(Boolean).join(" "),
        );
      }
    } catch (err) {
      setTestLlmResult(llmErrorText(err));
      if (err instanceof ApiError) {
        setLlmErrorDetails(JSON.stringify(err.detail, null, 2));
      }
    }
  }

  async function handleCopyLlmError() {
    if (!llmErrorDetails) return;
    await navigator.clipboard.writeText(llmErrorDetails);
  }

  async function handleTestDocling() {
    try {
      setTestDoclingResult("Testing…");
      const res = await testDoclingSettings();
      if (res.status === "ok")
        setTestDoclingResult("✅ Docling worker path is valid.");
      else setTestDoclingResult("❌ " + res.detail);
    } catch (err) {
      setTestDoclingResult("❌ " + messageOf(err));
    }
  }

  async function handleTestMistralOcr() {
    try {
      setTestMistralResult("Testing…");
      const res = await testMistralOcrSettings();
      if (res.status === "ok") {
        setTestMistralResult(
          `✅ Mistral ready (${res.model ?? "mistral-ocr-latest"}). No OCR pages processed.`,
        );
      } else {
        setTestMistralResult("❌ " + (res.detail ?? res.message ?? "Mistral OCR is not ready."));
      }
    } catch (err) {
      setTestMistralResult("❌ " + messageOf(err));
    }
  }

  async function handleTestKnowledgeWeaving() {
    try {
      setTestWeavingResult("Testing…");
      const res = await testKnowledgeWeavingSettings();
      if (res.status === "ok") {
        setTestWeavingResult("✅ DeepSeek Knowledge Weaving is ready.");
      } else {
        setTestWeavingResult("❌ " + (res.message ?? res.detail ?? "DeepSeek is not ready."));
      }
    } catch (err) {
      setTestWeavingResult("❌ " + messageOf(err));
    }
  }

  async function handleTestExport() {
    try {
      setTestExportResult("Testing…");
      const res = await testExportPath();
      if (res.status === "ok")
        setTestExportResult(`✅ Writable path: ${res.path}`);
      else setTestExportResult("❌ " + res.detail);
    } catch (err) {
      setTestExportResult("❌ " + messageOf(err));
    }
  }

  async function handlePreviewObsidianCleanup() {
    try {
      setObsidianCleanupResult("Scanning…");
      const res = await cleanupGeneratedObsidian(true);
      const count = res.candidates?.length ?? 0;
      setObsidianCleanupResult(
        count
          ? `${count} generated item(s) can be archived outside Obsidian.`
          : "No generated clutter found.",
      );
    } catch (err) {
      setObsidianCleanupResult("Cleanup scan failed: " + messageOf(err));
    }
  }

  async function handleRunObsidianCleanup() {
    if (!window.confirm("Archive generated Zayn clutter outside the vault? User notes are not deleted.")) {
      return;
    }
    try {
      setObsidianCleanupResult("Archiving…");
      const res = await cleanupGeneratedObsidian(false);
      setObsidianCleanupResult(
        `Archived ${res.moved?.length ?? 0} item(s) to ${res.archive_root ?? "App Support"}.`,
      );
    } catch (err) {
      setObsidianCleanupResult("Cleanup failed: " + messageOf(err));
    }
  }

  async function handleRefreshTtsStatus() {
    setIsRefreshingTtsStatus(true);
    setTtsStatusMessage(null);
    try {
      setTtsStatus(await getTtsStatus());
    } catch (err) {
      setTtsStatusMessage(messageOf(err));
    } finally {
      setIsRefreshingTtsStatus(false);
    }
  }

  async function handleRefreshAppleStatus() {
    try {
      setAppleStatus(await getAppleStatus());
    } catch {
      setAppleStatus(null);
    }
  }

  async function handleRefreshLearningProfiles() {
    setLearningProfileMessage(null);
    try {
      setLearningProfileStatus(await getLearningProfilesStatus());
    } catch (err) {
      setLearningProfileMessage(messageOf(err));
    }
  }

  async function handleSaveLearningProfileSettings() {
    if (!settings) return;
    setLearningProfileMessage("Saving...");
    try {
      const status = await updateLearningProfilesSettings({
        default_learning_profile:
          settings.learning_profiles.default_learning_profile,
        deep_learning_path: settings.learning_profiles.deep_learning_path,
        academic_study_path: settings.learning_profiles.academic_study_path,
      });
      setLearningProfileStatus(status);
      setLearningProfileMessage("Learning profiles saved.");
    } catch (err) {
      setLearningProfileMessage(messageOf(err));
    }
  }

  async function handleRefreshPersonalContext() {
    try {
      const status = await getPersonalContextStatus();
      setPersonalContextStatus(status);
      setPersonalContextMessage(null);
    } catch (err) {
      setPersonalContextMessage("Failed to refresh personal context: " + messageOf(err));
    }
  }

  async function handleSavePersonalContextSettings() {
    if (!settings) return;
    try {
      const status = await updatePersonalContextSettings({
        enabled: settings.personal_context.enabled,
        working_with_salim_path: settings.personal_context.working_with_salim_path,
      });
      setPersonalContextStatus(status);
      setPersonalContextMessage("Personal context saved.");
    } catch (err) {
      setPersonalContextMessage("Failed to save personal context: " + messageOf(err));
    }
  }

  async function handleRunBenchmark() {
    setIsBenchmarking(true);
    setTtsStatusMessage(null);
    setTestTtsResult(null);
    setCopyMessage(null);
    try {
      if (settings?.tts.provider === "none") {
        throw new Error("Speech output is disabled in Settings.");
      }
      const result = await runTtsBenchmark({
        provider: settings?.tts.provider,
        voice: settings?.tts.provider === "cartesia" 
          ? settings?.tts.cartesia.voice_id 
          : settings?.tts.azure_speech.voice,
      });
      setBenchmarkDiagnostic({
        timestamp: new Date().toISOString(),
        source: "benchmark",
        document_id: null,
        segment_id: "short-benchmark",
        cached: result.cached,
        duration_ms: result.duration_ms,
        timings: result.timings,
      });
      setTestTtsResult(
        `${result.tts_provider ?? "tts"} generated in ${ms(result.timings.total_ms)}.`,
      );
      if (!result.audio_url) {
        throw new Error("Speech service returned success but no audio URL.");
      }
      const audio = new Audio(result.audio_url);
      try {
        await audio.play();
      } catch (playErr) {
        const msg = messageOf(playErr);
        const contentType = result.audio_url.includes(".mp3") ? "audio/mpeg" : "audio/wav";
        const errorDetail = `MIME: ${contentType}. Error: ${msg}`;
        if (contentType === "audio/wav") {
           throw new Error(`Speech diagnostics received WAV audio, but this WebView rejected WAV playback. Zayn should be requesting MP3 for diagnostics. ${errorDetail}`);
        }
        if (msg.includes("not supported") || msg.includes("format")) {
           throw new Error(`Speech audio was generated (${contentType}), but playback is not supported by this WebView. ${errorDetail}`);
        }
        throw new Error(`Audio playback failed. ${errorDetail}`);
      }
      void handleRefreshTtsStatus();
    } catch (err) {
      setTtsStatusMessage(messageOf(err));
      setTestTtsResult("Speech output test failed: " + messageOf(err));
    } finally {
      setIsBenchmarking(false);
    }
  }

  async function handleCopyDiagnostics(entry: TtsDiagnosticEntry) {
    try {
      await navigator.clipboard.writeText(diagnosticToText(entry));
      setCopyMessage("Diagnostics copied.");
    } catch {
      setCopyMessage("Could not copy diagnostics.");
    }
  }

  if (!isOpen || !settings) return null;

  const azureConfigured = Boolean(settings.tts.azure_speech.api_key_configured || settings.tts.azure_speech.api_key);
  const cartesiaConfigured = Boolean(settings.tts.cartesia?.api_key_configured || settings.tts.cartesia?.api_key);
  const cartesiaSttConfigured = Boolean(settings.voice_input.cartesia?.api_key_configured || settings.voice_input.cartesia?.api_key);
  const voiceInput = settings.voice_input;
  const openaiVoiceConfigured = Boolean(voiceInput.openai_transcription_api_key_configured || voiceInput.openai_transcription_api_key);

  const renderGeneralSettings = () => (
    <section className="settings-section" data-settings-section="general">
      <h3 className="settings-section-title">General</h3>
      <div className="settings-grid">
        <label className="settings-field">
          <span className="field-label">Markdown Export Directory</span>
          <input
            type="text"
            className="field"
            value={settings?.exports.markdown_export_dir}
            onChange={(e) =>
              setSettings({
                ...settings!,
                exports: {
                  ...settings!.exports,
                  markdown_export_dir: e.target.value,
                },
              })
            }
          />
          <div className="field-hint">Fallback location for notes if Obsidian is not used.</div>
        </label>
      </div>
    </section>
  );

  const renderVoiceSettings = () => {
    if (!settings) return null;
    const vp = settings.voice_presence || {} as any;

    return (
      <section className="settings-section" data-settings-section="voice">
        <h3 className="settings-section-title">Voice</h3>
        
        <div className="voice-readiness-card simple-view">
          <div className="voice-readiness-head">
             <div>
               <span className="settings-eyebrow">Voice Status</span>
               <strong>{setupStatus.isReady ? "Ready" : "Setup Required"}</strong>
             </div>
             {speechPlaybackStatus && <span className="settings-badge">{speechPlaybackStatus}</span>}
          </div>
          <div className="voice-readiness-grid compact">
             <span>Microphone</span>
             <strong>{permissionState === "granted" ? "Ready" : "Needs Permission"}</strong>
             <span>Transcription</span>
             <strong>{voiceInputStatus?.status === "ready" ? "Ready" : "Not Configured"}</strong>
             <span>Speech Output</span>
             <strong>{settings.tts.provider === "azure_speech" ? (azureConfigured ? "Azure Ready" : "Azure Missing") : settings.tts.provider === "cartesia" ? (cartesiaConfigured ? "Sonic Ready" : "Sonic Missing") : "Not Configured"}</strong>
             <span>Hey Zayn</span>
             <strong>{setupStatus.isReady ? "Active" : "Setup Required"}</strong>
          </div>
          {ttsStatusMessage && <div className="inline-error">{ttsStatusMessage}</div>}
        </div>

        {/* Microphone */}
        <div className="settings-sub-section">
          <span className="field-label">Microphone</span>
          <div className="field-group-row">
            <select
              className="field"
              value={vp.preferred_input_device_id || ""}
              onChange={(e) => {
                const deviceId = e.target.value;
                const deviceLabel = devices.find(d => d.deviceId === deviceId)?.label || "";
                setSettings({
                  ...settings,
                  voice_presence: {
                    ...vp,
                    preferred_input_device_id: deviceId,
                    preferred_input_device_label: deviceLabel,
                  },
                });
              }}
            >
              <option value="">System Default</option>
              {devices.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-sm" onClick={refreshDevices}>Refresh</button>
            {permissionState !== "granted" && (
              <button type="button" className="btn btn-sm" onClick={requestMicPermission}>Grant Access</button>
            )}
          </div>
        </div>

        {/* Transcription */}
        <div className="settings-sub-section">
          <span className="field-label">Transcription Provider</span>
          <select
            className="field"
            value={voiceInput.voice_transcription_provider}
            onChange={(e) => setSettings({
              ...settings,
              voice_input: {
                ...voiceInput,
                voice_transcription_provider: e.target.value as any
              }
            })}
          >
            <option value="none">None (Disabled)</option>
            <option value="openai">OpenAI transcription</option>
            <option value="cartesia">Cartesia Ink</option>
          </select>
        </div>

        {/* OpenAI Transcription Fields */}
        {voiceInput.voice_transcription_provider === "openai" && (
          <div className="settings-sub-section">
            <span className="field-label">OpenAI Transcription Configuration</span>
            <div className="field-group-row">
              <input
                type="password"
                className="field"
                placeholder={openaiVoiceConfigured ? "•••••••• (Saved)" : "Enter OpenAI API key"}
                value={voiceInput.openai_transcription_api_key || ""}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    voice_input: {
                      ...voiceInput,
                      openai_transcription_api_key: e.target.value,
                    },
                  })
                }
              />
              <button type="button" className="btn btn-sm" onClick={handleRefreshVoiceInputStatus}>Check</button>
            </div>
          </div>
        )}

        {/* Cartesia Transcription Fields */}
        {voiceInput.voice_transcription_provider === "cartesia" && (
          <div className="settings-sub-section">
            <span className="field-label">Cartesia Ink Configuration</span>
            <div className="settings-grid">
              <label className="settings-field">
                <input
                  type="password"
                  className="field"
                  placeholder={cartesiaSttConfigured ? "•••••••• (Saved)" : "Enter Cartesia API key"}
                  value={voiceInput.cartesia?.api_key || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      voice_input: {
                        ...voiceInput,
                        cartesia: {
                          ...voiceInput.cartesia,
                          api_key: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="settings-field">
                <input
                  type="text"
                  className="field"
                  placeholder="Model (e.g. ink-2)"
                  value={voiceInput.cartesia?.model_id || "ink-2"}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      voice_input: {
                        ...voiceInput,
                        cartesia: {
                          ...voiceInput.cartesia,
                          model_id: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="settings-field">
                <input
                  type="text"
                  className="field"
                  placeholder="Language (e.g. en)"
                  value={voiceInput.cartesia?.language || "en"}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      voice_input: {
                        ...voiceInput,
                        cartesia: {
                          ...voiceInput.cartesia,
                          language: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
            </div>
            <p className="settings-help">Cartesia Ink transcribes your push-to-talk audio. Transcript preview and Send behavior are unchanged in this phase.</p>
          </div>
        )}
        {testTtsResult && <div className="test-result">{testTtsResult}</div>}

        {/* Speech Output Provider Selector */}
        <div className="settings-sub-section">
          <span className="field-label">Speech Output Provider</span>
          <select
            className="field"
            value={settings.tts.provider}
            onChange={(e) => setSettings({
              ...settings,
              tts: {
                ...settings.tts,
                provider: e.target.value as any
              }
            })}
          >
            <option value="azure_speech">Azure / Microsoft TTS</option>
            <option value="cartesia">Cartesia Sonic</option>
            <option value="chatterbox">Experimental Local Chatterbox</option>
            <option value="none">None (Disabled)</option>
          </select>
        </div>

        {/* Azure Fields */}
        {settings.tts.provider === "azure_speech" && (
          <div className="settings-sub-section">
            <span className="field-label">Azure Speech Configuration</span>
            <div className="settings-grid">
              <label className="settings-field">
                <input
                  type="password"
                  className="field"
                  placeholder={azureConfigured ? "•••••••• (Saved)" : "Enter Azure Speech key"}
                  value={settings.tts.azure_speech.api_key || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      tts: {
                        ...settings.tts,
                        azure_speech: {
                          ...settings.tts.azure_speech,
                          api_key: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="settings-field">
                <input
                  type="text"
                  className="field"
                  placeholder="Azure Region (e.g. eastus)"
                  value={settings.tts.azure_speech.region}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      tts: {
                        ...settings.tts,
                        azure_speech: {
                          ...settings.tts.azure_speech,
                          region: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
            </div>
          </div>
        )}

        {/* Cartesia Fields */}
        {settings.tts.provider === "cartesia" && (
          <div className="settings-sub-section">
            <span className="field-label">Cartesia Sonic Configuration</span>
            <div className="settings-grid">
              <label className="settings-field">
                <input
                  type="password"
                  className="field"
                  placeholder={cartesiaConfigured ? "•••••••• (Saved)" : "Enter Cartesia API key"}
                  value={settings.tts.cartesia.api_key || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      tts: {
                        ...settings.tts,
                        cartesia: {
                          ...settings.tts.cartesia,
                          api_key: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="settings-field">
                <input
                  type="text"
                  className="field"
                  placeholder="Model (e.g. sonic-3.5)"
                  value={settings.tts.cartesia.model_id}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      tts: {
                        ...settings.tts,
                        cartesia: {
                          ...settings.tts.cartesia,
                          model_id: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="settings-field">
                <input
                  type="text"
                  className="field"
                  placeholder="Voice ID"
                  value={settings.tts.cartesia.voice_id}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      tts: {
                        ...settings.tts,
                        cartesia: {
                          ...settings.tts.cartesia,
                          voice_id: e.target.value,
                        },
                      },
                    })
                  }
                />
              </label>
            </div>
            <p className="settings-help">
              Recommended Zayn voice ID: <code>7cf0e2b1-8daf-4fe4-89ad-f6039398f359</code>.
            </p>
            <p className="settings-help">Cartesia Sonic is used for Zayn’s spoken replies. Push-to-talk transcription still uses OpenAI until CART-2.</p>
          </div>
        )}

        {/* Spoken Feedback */}
        <div className="voice-readiness-card simple-view" style={{ marginTop: '1rem' }}>
          <div className="voice-readiness-head">
            <div>
              <span className="settings-eyebrow">Audible Feedback</span>
              <strong>{vp.spoken_feedback_enabled !== false ? "Enabled" : "Off"}</strong>
            </div>
            <label className="switch-row compact">
              <input
                type="checkbox"
                checked={vp.spoken_feedback_enabled !== false}
                onChange={(event) => {
                  setSettings({
                    ...settings,
                    voice_presence: {
                      ...vp,
                      spoken_feedback_enabled: event.target.checked,
                    },
                  });
                }}
              />
              <span>On / Off</span>
            </label>
          </div>
          <p className="settings-help">When on, Zayn speaks short acknowledgements after voice or typed commands. Short responses are sent to your selected speech provider.</p>
        </div>

        {/* Hey Zayn Status */}
        <div className="settings-sub-section">
           <span className="field-label">"Hey Zayn" Wake Word</span>
           <p className="settings-help">
              {setupStatus.isReady 
                ? "Active. Zayn listens locally for his name." 
                : "Setup required for real local wake word detection. Push-to-talk still works."}
           </p>
        </div>

        <div className="test-line" style={{ marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleRunBenchmark}
            disabled={isBenchmarking || !azureConfigured}
          >
            Test speech output
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => speech.speakText("Zayn speech output is ready.")}
            disabled={speech.isSpeaking || !latestTtsDiagnostic}
          >
            Speak last result
          </button>
          <button
            type="button"
            className={`btn btn-sm ${speech.isSpeaking ? 'btn-accent' : ''}`}
            onClick={() => speech.stopSpeaking({ interrupted: true })}
            disabled={!speech.isSpeaking}
          >
            Stop Speaking
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              speech.stopSpeaking({ interrupted: true });
              setSpeechPlaybackStatus("Voice state reset.");
            }}
          >
            Reset Voice State
          </button>
        </div>

        <details className="diagnostics-section" style={{ marginTop: "1.5rem" }}>
          <summary className="diagnostics-summary">Advanced Voice Diagnostics & Tuning</summary>
          <div className="settings-sub-section">
            <strong>Wake Engine Internals</strong>
            <div className="voice-readiness-grid">
              <span>Provider</span>
              <strong>{vp.wake_provider || "manual_test"}</strong>
              <span>Models</span>
              <strong>{setupStatus.isReady ? "Installed" : "Missing"}</strong>
              <span>Worker</span>
              <strong>{wakeStatus?.openwakeword?.message || "Idle"}</strong>
            </div>
            <div className="field-hint">Real local wake word detection requires melspectrogram and embedding models.</div>
            <button type="button" className="btn btn-xs" onClick={handleRefreshWakeStatus} style={{ marginTop: "8px" }}>Refresh Worker</button>
            <div className="field-group-row" style={{ marginTop: "8px" }}>
               <button type="button" className="btn btn-xs" onClick={() => {
                  const input = document.createElement("input");
                  input.type = "file";
                  input.accept = ".onnx";
                  input.multiple = true;
                  input.onchange = async (e) => {
                    const files = (e.target as HTMLInputElement).files;
                    if (files) {
                      for (const file of Array.from(files)) {
                        await uploadOWWRuntimeModel(file);
                      }
                      loadSettings();
                      handleRefreshWakeStatus();
                    }
                  };
                  input.click();
               }}>Upload Runtime Models</button>
               <button type="button" className="btn btn-xs" onClick={() => {
                  const input = document.createElement("input");
                  input.type = "file";
                  input.accept = ".onnx";
                  input.onchange = (e) => {
                    const file = (e.target as HTMLInputElement).files?.[0];
                    if (file) {
                      uploadOWWWakeModel(file).then(() => {
                        loadSettings();
                        handleRefreshWakeStatus();
                      }).catch(console.error);
                    }
                  };
                  input.click();
               }}>Upload Wake Model</button>
            </div>
          </div>
          
          <div className="settings-section-divider" />
          <strong>Calibration</strong>
          {wakeStatus?.openwakeword?.ready && (
             <div className="field-group-row" style={{ marginTop: "8px" }}>
               <button type="button" className={`btn btn-xs ${wakeStatus.openwakeword.calibration_mode ? "btn-accent" : ""}`} onClick={() => {
                 if (wakeStatus.openwakeword?.calibration_mode) stopOpenWakeWordProvider().then(() => handleRefreshWakeStatus());
                 else startOpenWakeWordCalibration().then(() => handleRefreshWakeStatus());
               }}>
                 {wakeStatus.openwakeword.calibration_mode ? "Stop Calibration" : "Start Calibration"}
               </button>
               {wakeStatus.openwakeword.calibration_mode && (
                 <button type="button" className="btn btn-xs" onClick={() => resetOpenWakeWordCalibration().then(() => handleRefreshWakeStatus())}>Reset Max</button>
               )}
             </div>
          )}
          {wakeStatus?.openwakeword?.calibration_mode && (
             <div className="field-hint" style={{ marginTop: "8px" }}>
                Current Score: <strong>{(wakeStatus.openwakeword.current_score || 0).toFixed(3)}</strong> | 
                Max observed: <strong>{(wakeStatus.openwakeword.max_score || 0).toFixed(3)}</strong>
             </div>
          )}

          <div className="settings-section-divider" />
          <strong>Conversation Mode</strong>
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={vp.conversation_mode?.enabled ?? true}
              onChange={(e) => {
                setSettings({
                  ...settings,
                  voice_presence: {
                    ...vp,
                    conversation_mode: {
                      ...(vp.conversation_mode || {} as any),
                      enabled: e.target.checked,
                    },
                  },
                });
              }}
            />
            <span>Enable Multi-turn Conversation</span>
          </label>
          <div className="settings-grid">
            <label className="settings-field compact">
              <span className="field-label">Follow-up timeout (ms)</span>
              <input
                type="number"
                className="field"
                value={vp.conversation_mode?.followup_timeout_ms ?? 6000}
                onChange={(e) => {
                  setSettings({
                    ...settings,
                    voice_presence: {
                      ...vp,
                      conversation_mode: {
                        ...(vp.conversation_mode || {} as any),
                        followup_timeout_ms: Number(e.target.value),
                      },
                    },
                  });
                }}
              />
            </label>
          </div>

          <div className="settings-section-divider" />
          <strong>Hands-Free & Automation</strong>
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={vp.conversation_mode?.hands_free_read_only_enabled ?? false}
              onChange={(e) => {
                setSettings({
                  ...settings,
                  voice_presence: {
                    ...vp,
                    conversation_mode: {
                      ...(vp.conversation_mode || {} as any),
                      hands_free_read_only_enabled: e.target.checked,
                    },
                  },
                });
              }}
            />
            <span>Hands-free read-only replies</span>
          </label>
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={vp.global_wake?.enabled ?? false}
              onChange={(e) => {
                const enabled = e.target.checked;
                setSettings({
                  ...settings,
                  voice_presence: {
                    ...vp,
                    global_wake: {
                      ...(vp.global_wake || {} as any),
                      enabled,
                    },
                  },
                });
                setGlobalWakeEnabled(enabled).catch(console.error);
              }}
            />
            <span>Background wake word detection</span>
          </label>
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={vp.global_wake?.keep_app_alive_in_menu_bar ?? false}
              onChange={(e) => {
                const vp = settings.voice_presence || {} as any;
                setSettings({
                  ...settings,
                  voice_presence: {
                    ...vp,
                    global_wake: {
                      ...(vp.global_wake || {} as any),
                      keep_app_alive_in_menu_bar: e.target.checked,
                    },
                  },
                });
              }}
            />
            <span>Keep Zayn running in menu bar when window closes</span>
          </label>
          <label className="settings-checkbox">
            <input
              type="checkbox"
              checked={vp.global_wake?.start_at_login?.enabled ?? false}
              onChange={(e) => {
                const gw = vp.global_wake || {} as any;
                const enabled = e.target.checked;
                setSettings({
                  ...settings,
                  voice_presence: {
                    ...vp,
                    global_wake: {
                      ...gw,
                      start_at_login: {
                        ...(gw.start_at_login || {} as any),
                        enabled,
                      },
                    },
                  },
                });
                if (enabled) {
                  enableStartAtLogin(gw.start_at_login?.launch_mode || "menu_bar_only").catch(console.error);
                } else {
                  disableStartAtLogin().catch(console.error);
                }
              }}
            />
            <span>Start Zayn automatically at login</span>
          </label>
          {autostartEnabled !== null && (
             <div className="field-hint" style={{ marginTop: "4px" }}>Start at Login: {autostartEnabled ? "Enabled" : "Disabled"}</div>
          )}
          {onSimulateWake && (
            <button type="button" className="btn btn-xs btn-ghost" style={{ marginTop: "8px" }} onClick={() => {
               showMainWindow().catch(console.error);
               onSimulateWake();
            }}>Simulate Background Wake</button>
          )}
          {wakePresence && (
             <div className="settings-diagnostics" style={{ marginTop: "1rem" }}>
                <span className="settings-eyebrow">Reliability Diagnostics</span>
                <div className="diagnostics-grid compact">
                   <span>Model</span><strong>{wakePresence.diagnostics.activeModelLabel || "None"}</strong>
                   <span>Focus Attempts</span><strong>{wakePresence.diagnostics.focusAttemptCount}</strong>
                   <span>Last Ignored</span><strong>{wakePresence.diagnostics.lastIgnoredReason || "None"}</strong>
                </div>
             </div>
          )}
        </details>
      </section>
    );
  };

  const renderModelSettings = () => {
    if (!settings) return null;
    const providerId = resolveProviderId(settings.llm.provider);
    return (
      <section className="settings-section" data-settings-section="models">
        <h3 className="settings-section-title">Models</h3>
        <p className="settings-help">
          Zayn uses DeepSeek Pro for reasoning and DeepSeek Flash for fast routing.
        </p>
        <div className="settings-grid">
          <label className="settings-field">
            <span className="field-label">Provider</span>
            <select
              className="field"
              value={providerId}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  llm: applyProviderDefaults(settings.llm, e.target.value),
                })
              }
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="settings-field">
            <span className="field-label">
              API Key
              {settings.llm.api_key_configured && <span className="field-badge">Configured</span>}
            </span>
            <input
              type="password"
              className="field"
              placeholder={settings.llm.api_key_configured ? "•••••••• (Saved)" : "Enter API key"}
              value={settings.llm.api_key || ""}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  llm: { ...settings.llm, api_key: e.target.value },
                })
              }
            />
          </label>
        </div>

        <details className="diagnostics-section" style={{ marginTop: "1rem" }}>
          <summary className="diagnostics-summary">Advanced Model Options</summary>
          {modelRolesStatus && (
            <div className="brain-role-grid" style={{ marginBottom: "1rem" }}>
              {modelRolesStatus.roles.slice(0, 3).map((role) => (
                <div className="brain-role-card compact" key={role.role}>
                  <strong>{role.display_label}</strong>
                  <small>{role.preferred_label} · {role.status}</small>
                </div>
              ))}
            </div>
          )}
          <label className="settings-field">
             <span className="field-label">Specific Model Name</span>
             <input
               type="text"
               className="field"
               value={settings.llm.model}
               onChange={(e) => setSettings({ ...settings, llm: { ...settings.llm, model: e.target.value } })}
             />
          </label>
          <div className="settings-sub-section">
            <strong>Knowledge Weaving (AI Notes)</strong>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={settings.knowledge_weaving?.enabled ?? false}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    knowledge_weaving: {
                      ...settings.knowledge_weaving,
                      enabled: e.target.checked,
                    },
                  })
                }
              />
              <span>Enable Knowledge Weaving</span>
            </label>
          </div>
          <div className="test-line">
            <button type="button" className="btn btn-sm" onClick={handleTestLlm}>Test Assistant</button>
            {testLlmResult && <span className="test-result">{testLlmResult}</span>}
            {llmErrorDetails && <button type="button" className="btn btn-xs" onClick={handleCopyLlmError}>Copy Error</button>}
            <button type="button" className="btn btn-sm" onClick={handleTestKnowledgeWeaving}>Test Weaver</button>
            {testWeavingResult && <span className="test-result">{testWeavingResult}</span>}
          </div>
        </details>
      </section>
    );
  };

  const renderKnowledgeSettings = () => {
    if (!settings) return null;
    return (
      <section className="settings-section" data-settings-section="knowledge obsidian">
        <h3 className="settings-section-title">Knowledge &amp; Notes</h3>
        
        <div className="settings-sub-section">
          <strong>Obsidian Export</strong>
          <label className="settings-check">
            <input
              type="checkbox"
              checked={settings.exports.write_to_obsidian}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  exports: {
                    ...settings.exports,
                    write_to_obsidian: e.target.checked,
                  },
                })
              }
            />
            <span>Write directly to an Obsidian vault</span>
          </label>
          <div className="settings-grid" style={{ opacity: settings.exports.write_to_obsidian ? 1 : 0.5 }}>
            <label className="settings-field">
              <span className="field-label">Vault Path</span>
              <input
                type="text"
                className="field"
                placeholder="/Users/name/Documents/Obsidian"
                disabled={!settings.exports.write_to_obsidian}
                value={settings.exports.obsidian_vault_path}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    exports: {
                      ...settings.exports,
                      obsidian_vault_path: e.target.value,
                    },
                  })
                }
              />
            </label>
          </div>
          <div className="test-line" style={{ marginTop: "8px" }}>
            <button type="button" className="btn btn-sm" onClick={handleTestExport}>Test Path</button>
            {testExportResult && <span className="test-result">{testExportResult}</span>}
          </div>
        </div>

        <details className="diagnostics-section" style={{ marginTop: "1rem" }}>
          <summary className="diagnostics-summary">Personal Context &amp; Profiles</summary>
          <div className="settings-sub-section">
             <strong>Learning Profiles</strong>
             <label className="settings-field">
              <span className="field-label">Default Learning Lens</span>
              <select
                className="field"
                value={settings.learning_profiles.default_learning_profile}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    learning_profiles: {
                      ...settings.learning_profiles,
                      default_learning_profile: e.target.value as LearningProfileId,
                    },
                  })
                }
              >
                <option value="deep_learning">Deep Learning</option>
                <option value="academic_study">Academic Study</option>
              </select>
            </label>
            <div className="test-line">
               <button type="button" className="btn btn-xs" onClick={handleSaveLearningProfileSettings}>Save Profile Settings</button>
               {learningProfileMessage && <span className="test-result">{learningProfileMessage}</span>}
               {learningProfileStatus && <span className="field-hint" style={{ marginLeft: "8px" }}>Profiles loaded.</span>}
            </div>
          </div>
          <div className="settings-sub-section">
            <strong>Global Personal Context</strong>
            <label className="checkbox-line">
              <input
                type="checkbox"
                checked={settings.personal_context.enabled}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    personal_context: {
                      ...settings.personal_context,
                      enabled: e.target.checked,
                    },
                  })
                }
              />
              <span>Use working_with_salim.md</span>
            </label>
            <div className="test-line">
               <button type="button" className="btn btn-xs" onClick={handleSavePersonalContextSettings}>Save Context Settings</button>
               {personalContextMessage && <span className="test-result">{personalContextMessage}</span>}
               {personalContextStatus && <span className="field-hint" style={{ marginLeft: "8px" }}>Context active.</span>}
            </div>
          </div>
          <div className="settings-sub-section">
             <strong>Obsidian Maintenance</strong>
             <div className="field-group-row">
                <button type="button" className="btn btn-xs" onClick={handlePreviewObsidianCleanup}>Scan Clutter</button>
                <button type="button" className="btn btn-xs btn-ghost" onClick={handleRunObsidianCleanup}>Archive Clutter</button>
             </div>
             {obsidianCleanupResult && <div className="field-hint" style={{ marginTop: "4px" }}>{obsidianCleanupResult}</div>}
          </div>
        </details>
      </section>
    );
  };

  const renderIntegrationSettings = () => {
    if (!settings) return null;
    return (
      <section className="settings-section" data-settings-section="integrations">
        <h3 className="settings-section-title">Integrations</h3>
        <div className="settings-grid">
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={settings.apple_integrations?.include_calendar_in_briefing ?? true}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  apple_integrations: {
                    ...settings.apple_integrations,
                    include_calendar_in_briefing: e.target.checked,
                  },
                })
              }
            />
            <span>Apple Calendar</span>
          </label>
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={settings.apple_integrations?.include_reminders_in_briefing ?? true}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  apple_integrations: {
                    ...settings.apple_integrations,
                    include_reminders_in_briefing: e.target.checked,
                  },
                })
              }
            />
            <span>Apple Reminders</span>
          </label>
          {appleStatus && (
            <div className="field-hint" style={{ marginTop: "4px" }}>
              Calendar: <strong>{appleStatus.calendar.permission_state}</strong> | 
              Reminders: <strong>{appleStatus.reminders.permission_state}</strong>
            </div>
          )}
        </div>

        <details className="diagnostics-section" style={{ marginTop: "1rem" }}>
          <summary className="diagnostics-summary">Advanced Parsing &amp; OCR</summary>
          <div className="settings-sub-section">
            <strong>Mistral OCR</strong>
            <label className="settings-toggle">
              <input
                type="checkbox"
                checked={settings.mistral_ocr?.enabled ?? false}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    mistral_ocr: {
                      ...(settings.mistral_ocr ?? { api_key: "", model: "mistral-ocr-latest", enabled: false }),
                      enabled: e.target.checked,
                    },
                  })
                }
              />
              <span>Enable Mistral Cloud OCR</span>
            </label>
            <div className="test-line">
               <button type="button" className="btn btn-xs" onClick={handleTestMistralOcr}>Test Mistral</button>
               {testMistralResult && <span className="test-result">{testMistralResult}</span>}
            </div>
          </div>
          <div className="settings-sub-section">
             <strong>Docling Parser</strong>
             <label className="settings-field">
              <span className="field-label">Python Path Override</span>
              <input
                type="text"
                className="field"
                placeholder="~/.venvs/zayn-docling/bin/python"
                value={settings.docling.python_path}
                onChange={(e) => setSettings({ ...settings, docling: { ...settings.docling, python_path: e.target.value } })}
              />
            </label>
            <div className="test-line">
               <button type="button" className="btn btn-xs" onClick={handleTestDocling}>Test Docling</button>
               {testDoclingResult && <span className="test-result">{testDoclingResult}</span>}
            </div>
          </div>
        </details>
      </section>
    );
  };

  const renderPrivacySettings = () => {
    if (!settings) return null;
    const permissionSummary = actionPermissions
    ? [
        actionPermissions.readOnlyAutoRun ? "Read-only actions can run directly" : "Read-only actions wait for review",
        actionPermissions.navigationAutoRun ? "Navigation can run directly" : "Navigation waits for review",
        actionPermissions.storeActionHistory ? "Local action history on" : "Local action history off",
      ].join(" · ")
    : "Loading local action permissions...";

    return (
      <section className="settings-section" data-settings-section="privacy">
        <h3 className="settings-section-title">Privacy &amp; Permissions</h3>
        <p className="settings-help">
          Zayn is local-first. Writes to Obsidian, tasks, or projects always require confirmation by default.
        </p>

        <div className="action-permission-summary">
          {permissionSummary}
        </div>

        {actionPermissions && (
          <div className="settings-grid action-permission-grid">
            <label className="settings-checkbox-row">
              <input
                type="checkbox"
                checked={actionPermissions.readOnlyAutoRun}
                onChange={(e) => void handleUpdateActionPermission("readOnlyAutoRun", e.target.checked)}
              />
              <span>Run read-only actions without confirmation.</span>
            </label>
            <label className="settings-checkbox-row">
              <input
                type="checkbox"
                checked={actionPermissions.navigationAutoRun}
                onChange={(e) => void handleUpdateActionPermission("navigationAutoRun", e.target.checked)}
              />
              <span>Run navigation actions without confirmation.</span>
            </label>
          </div>
        )}

        <div className="locked-action-rules">
          {lockedActionRules.map((rule) => <span key={rule.key}>{rule.label}</span>)}
        </div>
      </section>
    );
  };

  const renderAdvancedDiagnostics = () => {
    if (!settings) return null;
    return (
      <section className="settings-section" data-settings-section="advanced diagnostics">
        <h3 className="settings-section-title">Advanced Diagnostics</h3>
        <p className="settings-help">Technical logs and internal status for troubleshooting.</p>
        
        <details className="diagnostics-section">
          <summary className="diagnostics-summary">TTS &amp; Generation Logs</summary>
          <button type="button" className="btn btn-sm" onClick={handleRefreshTtsStatus} disabled={isRefreshingTtsStatus}>
            {isRefreshingTtsStatus ? "Refreshing..." : "Refresh TTS Status"}
          </button>
          {ttsStatus && (
            <div className="diagnostics-card" style={{ marginTop: "8px" }}>
              <div className="diagnostics-grid compact">
                 <span>Provider</span><strong>{ttsStatus.provider_label}</strong>
                 <span>Device</span><strong>{ttsStatus.resolved_device}</strong>
                 <span>Models</span><strong>{ttsStatus.english_model_loaded ? "English Loaded" : "Pending"}</strong>
              </div>
            </div>
          )}
          {ttsDiagnosticsHistory.length > 0 && (
            <div className="diagnostics-history">
              {ttsDiagnosticsHistory.slice(0, 5).map((entry) => (
                <div className="diagnostics-history-row" key={`${entry.timestamp}-${entry.segment_id}`}>
                  <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                  <strong>{ms(entry.timings.total_ms)}</strong>
                  <button type="button" className="btn btn-xs btn-ghost" style={{ marginLeft: "8px" }} onClick={() => handleCopyDiagnostics(entry)}>Copy</button>
                </div>
              ))}
            </div>
          )}
        </details>

        <details className="diagnostics-section" style={{ marginTop: "1rem" }}>
          <summary className="diagnostics-summary">Recent Zayn Activity</summary>
          <div className="action-history-actions">
            <button type="button" className="btn btn-sm" onClick={handleRefreshActionHistory}>Refresh</button>
            <button type="button" className="btn btn-sm" onClick={handleClearActionHistory} disabled={!actionHistory.length}>Clear History</button>
          </div>
          <div className="action-history-list" style={{ marginTop: "8px" }}>
            {actionHistory.slice(0, 5).map((record) => (
              <div className="action-history-item" key={record.id ?? record.planId}>
                <strong>{record.actionTitle || record.actionId}</strong>
                <small>{record.status} · {record.decision}</small>
              </div>
            ))}
          </div>
        </details>

        {settings.tts.provider === "cartesia" && (
          <details className="diagnostics-section" style={{ marginTop: "1rem" }}>
            <summary className="diagnostics-summary">Cartesia Sonic Tuning</summary>
            <div className="settings-sub-section">
              <div className="settings-grid">
                <label className="settings-field">
                  <span className="field-label">API Version</span>
                  <input
                    type="text"
                    className="field"
                    value={settings.tts.cartesia.api_version}
                    onChange={(e) => setSettings({
                      ...settings,
                      tts: { ...settings.tts, cartesia: { ...settings.tts.cartesia, api_version: e.target.value } }
                    })}
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">Output Format</span>
                  <input
                    type="text"
                    className="field"
                    value={settings.tts.cartesia.output_format}
                    onChange={(e) => setSettings({
                      ...settings,
                      tts: { ...settings.tts, cartesia: { ...settings.tts.cartesia, output_format: e.target.value } }
                    })}
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">Encoding</span>
                  <input
                    type="text"
                    className="field"
                    value={settings.tts.cartesia.encoding}
                    onChange={(e) => setSettings({
                      ...settings,
                      tts: { ...settings.tts, cartesia: { ...settings.tts.cartesia, encoding: e.target.value } }
                    })}
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">Sample Rate</span>
                  <input
                    type="number"
                    className="field"
                    value={settings.tts.cartesia.sample_rate}
                    onChange={(e) => setSettings({
                      ...settings,
                      tts: { ...settings.tts, cartesia: { ...settings.tts.cartesia, sample_rate: Number(e.target.value) } }
                    })}
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">Speed</span>
                  <input
                    type="number"
                    step="0.1"
                    className="field"
                    value={settings.tts.cartesia.speed}
                    onChange={(e) => setSettings({
                      ...settings,
                      tts: { ...settings.tts, cartesia: { ...settings.tts.cartesia, speed: Number(e.target.value) } }
                    })}
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">Volume</span>
                  <input
                    type="number"
                    step="0.1"
                    className="field"
                    value={settings.tts.cartesia.volume}
                    onChange={(e) => setSettings({
                      ...settings,
                      tts: { ...settings.tts, cartesia: { ...settings.tts.cartesia, volume: Number(e.target.value) } }
                    })}
                  />
                </label>
              </div>
              <p className="field-hint">Tuning values (1 = normal). Changing these will clear the local audio cache for Cartesia.</p>
            </div>
          </details>
        )}

        <details className="diagnostics-section" style={{ marginTop: "1rem" }}>
          <summary className="diagnostics-summary">System Paths &amp; Config</summary>
          <div className="diagnostics-card">
             <div className="diagnostics-grid compact">
                <span>Export Dir</span><strong className="diagnostics-path">{settings.exports.markdown_export_dir}</strong>
                <span>Vault Path</span><strong className="diagnostics-path">{settings.exports.obsidian_vault_path}</strong>
                <span>Python</span><strong className="diagnostics-path">{settings.docling.python_path || "Default"}</strong>
             </div>
          </div>
        </details>
      </section>
    );
  };

  const visibleDiagnostic = benchmarkDiagnostic ?? latestTtsDiagnostic;

  return (
    <div
      className="modal-scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <h2 className="modal-title">Zayn Settings</h2>
            {targetSection && (
              <p className="settings-target-note">
                Opened from Ask Zayn: {targetSection} settings
              </p>
            )}
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close settings"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="modal-body">
            {renderGeneralSettings()}
            {renderVoiceSettings()}
            {renderModelSettings()}
            {renderKnowledgeSettings()}
            {renderIntegrationSettings()}
            {renderPrivacySettings()}
            {renderAdvancedDiagnostics()}

            {visibleDiagnostic && (
               <div className="field-hint" style={{ marginTop: "1rem" }}>
                  Latest TTS: <strong>{visibleDiagnostic.provider_used || visibleDiagnostic.timings.provider}</strong> in {ms(visibleDiagnostic.timings.total_ms)}
                  <button type="button" className="btn btn-xs btn-ghost" style={{ marginLeft: "8px" }} onClick={() => handleCopyDiagnostics(visibleDiagnostic)}>Copy Info</button>
                  {copyMessage && <span style={{ marginLeft: "4px" }}>{copyMessage}</span>}
               </div>
            )}

            {actionSettingsMessage && <div className="inline-ok">{actionSettingsMessage}</div>}

            {error && <div className="inline-error">{error}</div>}
            {success && <div className="inline-ok">{success}</div>}
          </div>

          <div className="modal-foot">
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
            <button
              type="submit"
              className="btn btn-accent"
              disabled={isSaving}
            >
              {isSaving ? "Saving…" : "Save settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
