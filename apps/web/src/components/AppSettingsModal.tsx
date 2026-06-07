// The application settings modal — LLM provider, the Docling worker path,
// and Markdown / Obsidian export options. Local-first; everything is stored
// in the backend settings file.

import { Fragment, useState, useEffect } from "react";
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
  testLlmSettings,
  testDoclingSettings,
  testMistralOcrSettings,
  testKnowledgeWeavingSettings,
  showMainWindow,
  cleanupGeneratedObsidian,
  testExportPath,
  updatePicovoiceKey,
  deletePicovoiceKey,
  uploadKeywordModel,
  deleteKeywordModel,
  uploadOWWRuntimeModel,
  uploadOWWWakeModel,
  getOpenWakeWordDevices,
  startOpenWakeWordCalibration,
  resetOpenWakeWordCalibration,
  stopOpenWakeWordProvider,
  setGlobalWakeEnabled,
  enableStartAtLogin,
  disableStartAtLogin,
  isStartAtLoginEnabled,
} from "../api/client";
import { messageOf } from "../format";
import { useAudioInputDevices } from "../voice/useAudioInputDevices";
import { getVoiceSetupStatus } from "../voice/voiceSetupStatus";
import { useVoicePresenceSpeech } from "../voice/useVoicePresenceSpeech";
import type { WakeStatusResponse, WakeAudioDevice } from "../types";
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
    models: [
    ],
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
  const [testDoclingResult, setTestDoclingResult] = useState<string | null>(
    null,
  );
  const [testMistralResult, setTestMistralResult] = useState<string | null>(
    null,
  );
  const [testWeavingResult, setTestWeavingResult] = useState<string | null>(null);
  const [testTtsResult, setTestTtsResult] = useState<string | null>(null);
  const [testExportResult, setTestExportResult] = useState<string | null>(null);
  const [obsidianCleanupResult, setObsidianCleanupResult] = useState<string | null>(null);
  const [ttsStatus, setTtsStatus] = useState<TtsStatusResponse | null>(null);
  const [autostartEnabled, setAutostartEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    if (isOpen) {
      isStartAtLoginEnabled().then(setAutostartEnabled).catch(console.error);
    }
  }, [isOpen]);
  const [voiceInputStatus, setVoiceInputStatus] =
    useState<VoiceStatusResponse | null>(null);
  const [wakeStatus, setWakeStatus] = useState<WakeStatusResponse | null>(null);
  const [modelRolesStatus, setModelRolesStatus] =
    useState<ModelRolesStatusResponse | null>(null);
  const [learningProfileStatus, setLearningProfileStatus] =
    useState<LearningProfilesStatusResponse | null>(null);
  const [personalContextStatus, setPersonalContextStatus] =
    useState<PersonalContextStatusResponse | null>(null);
  const [appleStatus, setAppleStatus] = useState<AppleStatusResponse | null>(null);
  const [actionHistory, setActionHistory] = useState<ZaynActionHistoryRecord[]>([]);
  const [actionPermissions, setActionPermissions] =
    useState<ZaynActionPermissionSettings | null>(null);
  const [lockedActionRules, setLockedActionRules] = useState<ZaynLockedActionRule[]>([]);
  const [actionSettingsMessage, setActionSettingsMessage] = useState<string | null>(null);
  const [learningProfileMessage, setLearningProfileMessage] =
    useState<string | null>(null);
  const [personalContextMessage, setPersonalContextMessage] =
    useState<string | null>(null);
  const [ttsStatusMessage, setTtsStatusMessage] = useState<string | null>(null);
  const [speechPlaybackStatus, setSpeechPlaybackStatus] = useState<string | null>(null);
  const [isRefreshingTtsStatus, setIsRefreshingTtsStatus] = useState(false);
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [benchmarkDiagnostic, setBenchmarkDiagnostic] =
    useState<TtsDiagnosticEntry | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);

  const [owwDevices, setOwwDevices] = useState<WakeAudioDevice[]>([]);

  const { devices, permissionState, requestMicPermission, refreshDevices } = useAudioInputDevices();
  const speech = useVoicePresenceSpeech({
    onSpeechStart: () => setSpeechPlaybackStatus("Speaking test audio..."),
    onSpeechEnd: () => setSpeechPlaybackStatus("Speech playback completed."),
    onSpeechInterrupted: () => setSpeechPlaybackStatus("Speech playback stopped."),
    onError: (error) => setSpeechPlaybackStatus(`Speech playback error: ${error.message}`),
  });

  const setupStatus = getVoiceSetupStatus(settings, wakeStatus);

  async function handleRefreshOWWDevices() {
    try {
      const list = await getOpenWakeWordDevices();
      setOwwDevices(list);
    } catch (err) {
      console.error("Failed to refresh OWW devices", err);
    }
  }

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

    // A copy without the read-only flag; keep the existing key if blank.
    const payload = JSON.parse(JSON.stringify(settings));
    payload.llm = applyProviderDefaults(
      payload.llm,
      resolveProviderId(payload.llm.provider),
    );
    delete payload.llm.api_key_configured;
    if (!payload.llm.api_key) {
      delete payload.llm.api_key;
    }
    if (payload.tts?.azure_speech) {
      delete payload.tts.azure_speech.api_key_configured;
      if (!payload.tts.azure_speech.api_key) {
        delete payload.tts.azure_speech.api_key;
      }
    }
    if (payload.voice_input) {
      delete payload.voice_input.openai_transcription_api_key_configured;
      if (!payload.voice_input.openai_transcription_api_key) {
        delete payload.voice_input.openai_transcription_api_key;
      }
      payload.voice_input.voice_transcription_max_duration_seconds = Math.min(
        360,
        Math.max(1, Number(payload.voice_input.voice_transcription_max_duration_seconds) || 90),
      );
    }
    if (payload.mistral_ocr) {
      delete payload.mistral_ocr.api_key_configured;
      if (!payload.mistral_ocr.api_key) {
        delete payload.mistral_ocr.api_key;
      }
    }
    if (payload.knowledge_weaving) {
      delete payload.knowledge_weaving.deepseek_api_key_configured;
      if (!payload.knowledge_weaving.deepseek_api_key) {
        delete payload.knowledge_weaving.deepseek_api_key;
      }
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
        voice: settings?.tts.azure_speech.voice,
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
        // Extract more info if possible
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

  const providerId = resolveProviderId(settings.llm.provider);
  const visibleDiagnostic = benchmarkDiagnostic ?? latestTtsDiagnostic;
  const ttsProvider = settings.tts.provider;
  const azureConfigured = Boolean(
    settings.tts.azure_speech.api_key_configured
      || settings.tts.azure_speech.api_key,
  );
  const voiceInput = settings.voice_input;
  const openaiVoiceConfigured = Boolean(
    voiceInput.openai_transcription_api_key_configured
      || voiceInput.openai_transcription_api_key,
  );
  const permissionSummary = actionPermissions
    ? [
        actionPermissions.readOnlyAutoRun ? "Read-only actions can run directly" : "Read-only actions wait for review",
        actionPermissions.navigationAutoRun ? "Navigation can run directly" : "Navigation waits for review",
        actionPermissions.storeActionHistory ? "Local action history on" : "Local action history off",
      ].join(" · ")
    : "Loading local action permissions...";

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
            {/* Zayn voice */}
            <section className="settings-section" data-settings-section="voice tts">
              <h3 className="settings-section-title">
                Voice · Microsoft TTS
              </h3>
              <p className="settings-help">
                Microsoft TTS is Zayn's primary spoken voice. Azure Ollie is
                the current Microsoft voice configuration for fast live reading.
                Generated audio is cached locally, so replaying already
                generated chunks does not cost again.
              </p>
              <div className="settings-grid">
                <label className="settings-field">
                  <span className="field-label">Voice Provider</span>
                  <select
                    className="field"
                    value={ttsProvider}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        tts: {
                          ...settings.tts,
                          provider: e.target.value as
                            | "azure_speech"
                            | "chatterbox"
                            | "none",
                        },
                      })
                    }
                  >
                    <option value="none">None (Disabled)</option>
                    <option value="azure_speech">
                      Microsoft TTS — Ollie Multilingual (recommended)
                    </option>
                    <option value="chatterbox">
                      Experimental Local Chatterbox
                    </option>
                  </select>
                </label>

                <label className="settings-field">
                  <span className="field-label">
                    Microsoft TTS Key
                    {azureConfigured && (
                      <span className="field-badge">Configured</span>
                    )}
                  </span>
                  <input
                    type="password"
                    className="field"
                    placeholder={
                      azureConfigured
                        ? "•••••••• (leave blank to keep existing)"
                        : "Enter Azure Speech key"
                    }
                    value={settings.tts.azure_speech.api_key || ""}
                    disabled={ttsProvider !== "azure_speech"}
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
                  <span className="field-label">Azure Region</span>
                  <input
                    type="text"
                    className="field"
                    placeholder="eastus"
                    value={settings.tts.azure_speech.region}
                    disabled={ttsProvider !== "azure_speech"}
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

                <label className="settings-field">
                  <span className="field-label">Azure Voice</span>
                  <input
                    type="text"
                    className="field"
                    value={settings.tts.azure_speech.voice}
                    disabled={ttsProvider !== "azure_speech"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        tts: {
                          ...settings.tts,
                          azure_speech: {
                            ...settings.tts.azure_speech,
                            voice: e.target.value,
                          },
                        },
                      })
                    }
                  />
                </label>
              </div>

              {ttsProvider === "chatterbox" && (
                <p className="settings-help">
                  Chatterbox keeps the local reference voice path available,
                  but diagnostics showed it can be much slower for live reading.
                </p>
              )}

              <div className="voice-input-settings-card">
                <div>
                  <span className="field-label">Voice Input / Push-to-Talk</span>
                  <strong>
                    {voiceInputStatus?.status === "ready"
                      ? `${voiceInputStatus.provider_label} ready`
                      : voiceInputStatus?.user_message ?? "Missing transcription provider"}
                  </strong>
                  <p>
                    {voiceInputStatus?.user_message
                      ?? "Zayn checks push-to-talk status from the local backend."}
                  </p>
                </div>
                <div className="settings-grid">
                  <label className="settings-field">
                    <span className="field-label">Transcription Provider</span>
                    <select
                      className="field"
                      value={voiceInput.voice_transcription_provider}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          voice_input: {
                            ...voiceInput,
                            voice_transcription_provider: e.target.value as typeof voiceInput.voice_transcription_provider,
                          },
                        })
                      }
                    >
                      <option value="none">None</option>
                      <option value="openai">OpenAI</option>
                      <option value="groq_future" disabled>Groq — coming later</option>
                      <option value="local_whisper_future" disabled>Local Whisper — coming later</option>
                    </select>
                  </label>
                  <label className="settings-field">
                    <span className="field-label">
                      OpenAI Transcription Key
                      {openaiVoiceConfigured && <span className="field-badge">Configured</span>}
                    </span>
                    <input
                      type="password"
                      className="field"
                      placeholder={openaiVoiceConfigured ? "•••••••• (leave blank to keep existing)" : "Enter OpenAI API key"}
                      value={voiceInput.openai_transcription_api_key || ""}
                      disabled={voiceInput.voice_transcription_provider !== "openai"}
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
                  </label>
                  <label className="settings-field">
                    <span className="field-label">Transcription Model</span>
                    <select
                      className="field"
                      value={voiceInput.openai_transcription_model}
                      disabled={voiceInput.voice_transcription_provider !== "openai"}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          voice_input: {
                            ...voiceInput,
                            openai_transcription_model: e.target.value,
                          },
                        })
                      }
                    >
                      <option value="gpt-4o-transcribe">gpt-4o-transcribe</option>
                      <option value="gpt-4o-mini-transcribe">gpt-4o-mini-transcribe</option>
                    </select>
                  </label>
                  <label className="settings-field">
                    <span className="field-label">Language</span>
                    <input
                      type="text"
                      className="field"
                      placeholder="blank = auto"
                      value={voiceInput.voice_transcription_language}
                      disabled={voiceInput.voice_transcription_provider !== "openai"}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          voice_input: {
                            ...voiceInput,
                            voice_transcription_language: e.target.value.trim().toLowerCase(),
                          },
                        })
                      }
                    />
                  </label>
                  <label className="settings-field">
                    <span className="field-label">Max Duration Seconds</span>
                    <input
                      type="number"
                      min={1}
                      max={360}
                      className="field"
                      value={voiceInput.voice_transcription_max_duration_seconds}
                      disabled={voiceInput.voice_transcription_provider !== "openai"}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          voice_input: {
                            ...voiceInput,
                            voice_transcription_max_duration_seconds: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                </div>
                <label className="settings-checkbox-row">
                  <input
                    type="checkbox"
                    checked={voiceInput.openai_transcription_prompt_enabled}
                    disabled={voiceInput.voice_transcription_provider !== "openai"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_input: {
                          ...voiceInput,
                          openai_transcription_prompt_enabled: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Use a short Zayn context prompt for names, project titles, Islamic terms, and common commands.</span>
                </label>
                <label className="settings-checkbox-row">
                  <input
                    type="checkbox"
                    checked={voiceInput.voice_transcription_show_provider_badge}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_input: {
                          ...voiceInput,
                          voice_transcription_show_provider_badge: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Show provider badge in Companion.</span>
                </label>
                <div className="voice-input-safety-list" aria-label="Voice input safety">
                  <span>Zayn only listens when you press Talk.</span>
                  <span>Transcripts are shown before they run.</span>
                  <span>Cloud transcription sends audio to the selected provider.</span>
                  <span>No wake word or background listening is enabled.</span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleRefreshVoiceInputStatus}
                >
                  Refresh voice input
                </button>
              </div>

              <div className="voice-readiness-card">
                <div className="voice-readiness-head">
                  <div>
                    <span className="settings-eyebrow">Spoken feedback</span>
                    <strong>
                      {settings.voice_presence?.spoken_progress_enabled === false
                        ? "Off"
                        : ttsProvider === "none"
                          ? "Provider disabled"
                          : (ttsProvider === "azure_speech" && !azureConfigured)
                            ? "Provider not configured"
                            : speech.isSpeaking
                              ? "Speaking"
                              : "Ready if browser playback is allowed"}
                    </strong>
                  </div>
                  <label className="switch-row compact">
                    <input
                      type="checkbox"
                      checked={settings.voice_presence?.spoken_progress_enabled !== false}
                      onChange={(event) => {
                        const vp = settings.voice_presence || {} as NonNullable<LocalSettings["voice_presence"]>;
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...vp,
                            spoken_progress_enabled: event.target.checked,
                          },
                        });
                      }}
                    />
                    <span>Speak short command results</span>
                  </label>
                </div>
                <div className="voice-readiness-grid">
                  <span>Provider</span>
                  <strong>{ttsStatus?.provider_label || ttsProvider}</strong>
                  <span>Configured</span>
                  <strong>
                    {ttsProvider === "none"
                      ? "Disabled"
                      : ttsProvider === "azure_speech"
                        ? (azureConfigured ? "Yes" : "Missing Azure key/region")
                        : "Yes"}
                  </strong>
                  <span>Last status</span>
                  <strong>{speechPlaybackStatus || ttsStatusMessage || testTtsResult || "No speech test yet"}</strong>
                </div>
                <p className="settings-help">
                  Real commands use this same short-speech path. If spoken feedback is off or the provider is unavailable, Zayn should say so visibly instead of failing silently.
                </p>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => speech.speakText("Zayn speech output is ready.")}
                    disabled={
                      speech.isSpeaking ||
                      ttsProvider === "none" ||
                      (ttsProvider === "azure_speech" && !azureConfigured)
                    }
                  >
                    Test speech output
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => speech.speakText("Last speech diagnostic is available.")}
                    disabled={speech.isSpeaking || !latestTtsDiagnostic}
                  >
                    Speak last result
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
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
                      setTestTtsResult(null);
                      setTtsStatusMessage(null);
                      setSpeechPlaybackStatus("Voice state reset. Pending writes and confirmations were not changed.");
                    }}
                  >
                    Reset Voice State
                  </button>
                </div>
              </div>

              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced Speech Diagnostics (TTS)
                </summary>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleRunBenchmark}
                    disabled={
                      isBenchmarking || 
                      ttsProvider === "none" ||
                      (ttsProvider === "azure_speech" && !azureConfigured)
                    }
                    title={
                      ttsProvider === "none" 
                        ? "Speech output is disabled." 
                        : (ttsProvider === "azure_speech" && !azureConfigured)
                        ? "Configure Azure Speech key and region first."
                        : ""
                    }
                  >
                    {isBenchmarking ? "Testing speech output..." : "Test speech output"}
                  </button>
                  {testTtsResult && (
                    <span className="test-result">{testTtsResult}</span>
                  )}
                </div>
              </details>
            </section>

            <section className="settings-section" data-settings-section="voice presence microphone">
              <h3 className="settings-section-title">
                Voice Presence (Preview)
              </h3>
              <p className="settings-help">
                Configure Zayn's in-app voice presence. Push-to-talk and in-app wake can start a command; Conversation Mode controls whether Zayn stays with you for follow-ups.
              </p>

              <div className="voice-readiness-card">
                <div className="voice-readiness-head">
                  <div>
                    <span className="settings-eyebrow">Hey Zayn readiness</span>
                    <strong>
                      {settings.voice_presence?.mode !== "in_app_wake" && !settings.voice_presence?.global_wake?.enabled
                        ? "Wake word off"
                        : setupStatus.isReady
                          ? (wakeStatus?.openwakeword?.model_label
                            ? `Wake phrase ready: ${wakeStatus.openwakeword.model_label}`
                            : "Hey Zayn ready")
                          : "Hey Zayn setup required"}
                    </strong>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={handleRefreshWakeStatus}>
                    Refresh wake status
                  </button>
                </div>
                <div className="voice-readiness-grid">
                  <span>Provider</span>
                  <strong>{settings.voice_presence?.wake_provider || "manual_test"}</strong>
                  <span>Mic permission</span>
                  <strong>{permissionState}</strong>
                  <span>Wake model</span>
                  <strong>
                    {wakeStatus?.openwakeword?.model_configured
                      ? wakeStatus.openwakeword.model_label || "Installed"
                      : settings.voice_presence?.wake_provider === "openwakeword_local"
                        ? "Missing"
                        : "Not required for manual test"}
                  </strong>
                  <span>Wake worker</span>
                  <strong>
                    {wakeStatus?.openwakeword?.listening
                      ? "Listening locally"
                      : wakeStatus?.openwakeword?.ready
                        ? "Ready, not listening"
                        : wakeStatus?.openwakeword?.message || "Not running"}
                  </strong>
                  <span>Selected mic</span>
                  <strong>
                    {settings.voice_presence?.preferred_input_device_label ||
                      settings.voice_presence?.openwakeword?.selected_input_device_label ||
                      "Default or unknown"}
                  </strong>
                </div>
                {!setupStatus.isReady && (
                  <p className="settings-help">
                    Setup reason: {setupStatus.steps.find((step) => step.status === "missing" || step.status === "error")?.detail || "Wake is off, incomplete, or using manual test only."}
                  </p>
                )}
              </div>
              
              <div className="settings-grid">
                <label className="settings-field">
                  <span className="field-label">Active Voice Mode</span>
                  <select
                    className="field"
                    value={settings.voice_presence?.mode || "push_to_talk"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...(settings.voice_presence || {
                            enabled: false,
                            wake_phrase: "Hey Zayn",
                            greeting_style: "casual",
                            spoken_acknowledgements_enabled: true,
                            spoken_progress_enabled: true,
                            followup_listening_enabled: true,
                            transcript_preview_required: true,
                            store_audio: false,
                            store_transcript_previews: true,
                            store_full_voice_transcripts: false,
                            local_wake_detection_enabled: false,
                            global_wake: {
                              enabled: false,
                              pause_when_speaking: true,
                              keep_app_alive_in_menu_bar: false,
                              show_menu_bar_status: true,
                              start_at_login: {
                                enabled: false,
                                launch_mode: "menu_bar_only",
                                requires_explicit_global_wake_for_listening: true
                              },
                              no_command_buffering: true
                            },
                            conversation_mode: {
                              enabled: true,
                              default_mode: "single_turn",
                              keep_listening_after_result: false,
                              max_turns_per_session: 8,
                              idle_timeout_ms: 20000,
                              followup_timeout_ms: 6000,
                              require_transcript_preview: true,
                              hands_free_read_only_enabled: false,
                              hands_free_review_countdown_ms: 3000,
                              hands_free_allowed_safety: ["read_only"],
                              allow_read_only_auto_response: false,
                              allow_voice_confirmations_for_writes: false,
                              allow_external_actions_hands_free: false,
                              allow_settings_changes_hands_free: false,
                            },
                          } as any),
                          mode: e.target.value as any,
                        },
                      })
                    }
                  >
                    <option value="push_to_talk">Push-to-Talk (Active)</option>
                    <option value="in_app_wake">In-App "Hey Zayn" (Experimental)</option>
                    <option value="global" disabled>Global Background Wake (Future)</option>
                  </select>
                </label>

                <label className="settings-field">
                  <span className="field-label">Enable Local Wake Engine</span>
                  <label className="settings-checkbox">
                    <input
                      type="checkbox"
                      checked={settings.voice_presence?.enabled ?? false}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...(settings.voice_presence || {} as any),
                            enabled: e.target.checked,
                          },
                        })
                      }
                    />
                    <span>Allow offline wake detection while app is active</span>
                  </label>
                  <div className="field-hint">
                    In-app wake listens locally while Zayn is open. Ambient audio is not sent to cloud transcription for wake detection.
                  </div>
                </label>

                <label className="settings-field">
                  <span className="field-label">Input Microphone</span>
                  <div className="field-group-row">
                    <select
                      className="field"
                      value={settings.voice_presence?.preferred_input_device_id || ""}
                      onChange={(e) => {
                        const deviceId = e.target.value;
                        const deviceLabel = devices.find(d => d.deviceId === deviceId)?.label || "";
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...(settings.voice_presence || {} as any),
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
                    <button type="button" className="btn btn-sm" onClick={refreshDevices}>
                      Refresh
                    </button>
                    {permissionState !== "granted" && (
                      <button type="button" className="btn btn-sm" onClick={requestMicPermission}>
                        Grant Access
                      </button>
                    )}
                  </div>
                  <div className="field-hint">
                    Choose the microphone Zayn should listen through. A dedicated desk mic usually gives the best wake-word accuracy.
                    {permissionState !== "granted" && " Device names are hidden until permission is granted."}
                  </div>
                </label>

                <label className="settings-field">
                  <span className="field-label">Wake Phrase</span>
                  <input
                    type="text"
                    className="field"
                    value={settings.voice_presence?.wake_phrase || "Hey Zayn"}
                    disabled
                  />
                </label>

                <label className="settings-field">
                  <span className="field-label">Wake Engine Provider</span>
                  <select
                    className="field"
                    value={settings.voice_presence?.wake_provider || "manual_test"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...(settings.voice_presence || {} as any),
                          wake_provider: e.target.value as any,
                        },
                      })
                    }
                  >
                    <option value="manual_test">Manual Test Provider — Works now</option>
                    <option value="openwakeword_local">openWakeWord Local — Open/local prototype</option>
                    <option value="porcupine_web">Porcupine Web — Optional Picovoice setup</option>
                    <option value="sherpa_onnx_future" disabled>sherpa-onnx (Future)</option>
                  </select>
                  <div className="field-hint">
                    Zayn can use different local wake engines. Manual test is always available. openWakeWord is the preferred open/local path. Porcupine remains optional if you already have Picovoice credentials and a Web .ppn model.
                  </div>
                </label>
              </div>

              {settings.voice_presence?.wake_provider === "openwakeword_local" && (
                <div className="settings-sub-section" style={{ marginTop: "1rem" }}>
                  <strong>Voice Setup: openWakeWord Local</strong>
                  <p className="settings-help">
                    Follow these steps to enable real on-device wake detection. No audio leaves your machine for detection.
                  </p>

                  <div className="voice-setup-flow" style={{ marginTop: "1rem" }}>
                    {setupStatus.steps.map((step, idx) => (
                      <div key={step.id} className={`setup-card status-${step.status}`}>
                        <div className="setup-card-main">
                          <div className="setup-step-num">{idx + 1}</div>
                          <div className="setup-step-info">
                            <div className="setup-step-label">
                              {step.label}
                              <span className={`setup-badge badge-${step.status}`}>
                                {step.status === "complete" ? "Ready" : step.status === "warning" ? "Notice" : "Pending"}
                              </span>
                            </div>
                            <div className="setup-step-detail">{step.detail}</div>
                          </div>
                          <div className="setup-step-action">
                            {step.id === "runtime_models" && (
                              <button 
                                type="button" 
                                className="btn btn-sm"
                                onClick={() => {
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
                                }}
                              >
                                Upload .onnx
                              </button>
                            )}
                            {step.id === "wake_model" && (
                              <button 
                                type="button" 
                                className="btn btn-sm"
                                onClick={() => {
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
                                }}
                              >
                                {settings.voice_presence?.openwakeword?.model_path ? "Change" : "Upload"}
                              </button>
                            )}
                            {step.id === "microphone" && (
                              <select
                                className="field field-sm"
                                style={{ width: "auto" }}
                                value={settings.voice_presence?.openwakeword?.selected_input_device_index ?? -1}
                                onChange={(e) => {
                                  const index = parseInt(e.target.value);
                                  const device = owwDevices.find(d => d.index === index);
                                  const vp = settings.voice_presence || {} as any;
                                  setSettings({
                                    ...settings,
                                    voice_presence: {
                                      ...vp,
                                      openwakeword: {
                                        ...(vp.openwakeword || {} as any),
                                        selected_input_device_index: index,
                                        selected_input_device_label: device?.name || "",
                                        selected_input_device_id: device?.id || ""
                                      }
                                    }
                                  });
                                }}
                              >
                                <option value={-1}>Default Mic</option>
                                {owwDevices.map(d => (
                                  <option key={d.id} value={d.index}>{d.name}</option>
                                ))}
                              </select>
                            )}
                            {step.id === "calibration" && (
                              <button 
                                type="button" 
                                className={`btn btn-sm ${wakeStatus?.openwakeword?.calibration_mode ? "btn-accent" : ""}`}
                                onClick={() => {
                                  if (wakeStatus?.openwakeword?.calibration_mode) {
                                    stopOpenWakeWordProvider().then(() => handleRefreshWakeStatus());
                                  } else {
                                    startOpenWakeWordCalibration().then(() => handleRefreshWakeStatus());
                                  }
                                }}
                                disabled={!wakeStatus?.openwakeword?.ready && !wakeStatus?.openwakeword?.calibration_mode}
                              >
                                {wakeStatus?.openwakeword?.calibration_mode ? "Stop" : "Test"}
                              </button>
                            )}
                          </div>
                        </div>

                        {step.id === "calibration" && wakeStatus?.openwakeword?.calibration_mode && (
                          <div className="setup-card-expand">
                            <div className="calibration-metrics">
                              <div className="metric-row">
                                <span>Current Score</span>
                                <strong>{(wakeStatus.openwakeword.current_score || 0).toFixed(3)}</strong>
                              </div>
                              <div className="metric-bar-bg">
                                <div className="metric-bar-fill" style={{ 
                                  width: `${(wakeStatus.openwakeword.current_score || 0) * 100}%`,
                                  background: (wakeStatus.openwakeword.current_score || 0) >= (wakeStatus.openwakeword.threshold || 0.5) ? "var(--green-soft)" : "var(--gold-soft)"
                                }} />
                                <div className="metric-threshold-line" style={{ left: `${(wakeStatus.openwakeword.threshold || 0.5) * 100}%` }} />
                              </div>
                              <div className="metric-guidance">
                                {wakeStatus.openwakeword.max_score > 0 ? (
                                  <>
                                    Max observed: <strong>{wakeStatus.openwakeword.max_score.toFixed(3)}</strong>. 
                                    Detections: <strong>{wakeStatus.openwakeword.detection_count}</strong>.
                                    {wakeStatus.openwakeword.max_score > 0.3 && (
                                      <div style={{ color: "var(--gold-soft)", marginTop: "4px" }}>
                                        💡 Recommended threshold: <strong>{(wakeStatus.openwakeword.max_score * 0.7).toFixed(2)}</strong>.
                                        <small style={{ display: "block", color: "var(--text-dim)", fontSize: "10px", marginTop: "2px" }}>
                                          Raise threshold if Zayn wakes too easily. Lower if he misses your phrase.
                                        </small>
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <>Stay quiet for baseline, then say your phrase clearly while in a quiet room.</>
                                )}
                              </div>
                              <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
                                <button 
                                  type="button" 
                                  className="btn btn-xs"
                                  onClick={() => resetOpenWakeWordCalibration().then(() => handleRefreshWakeStatus())}
                                >
                                  Reset Max
                                </button>
                                {wakeStatus.openwakeword.max_score > 0.3 && (
                                  <button 
                                    type="button" 
                                    className="btn btn-xs btn-outline"
                                    onClick={() => {
                                      const vp = settings.voice_presence || {} as any;
                                      const oww = wakeStatus?.openwakeword;
                                      if (!oww) return;
                                      const rec = parseFloat((oww.max_score * 0.7).toFixed(2));
                                      setSettings({
                                        ...settings,
                                        voice_presence: {
                                          ...vp,
                                          openwakeword: {
                                            ...(vp.openwakeword || {} as any),
                                            threshold: rec
                                          }
                                        }
                                      });
                                    }}
                                  >
                                    Use Recommended
                                  </button>
                                )}
                              </div>
                              <div className="settings-field" style={{ marginTop: "1rem" }}>
                                <span className="field-label">Sensitivity Threshold</span>
                                <input
                                  type="range"
                                  min="0.1"
                                  max="0.95"
                                  step="0.05"
                                  className="field"
                                  style={{ padding: 0 }}
                                  value={settings.voice_presence?.openwakeword?.threshold ?? 0.5}
                                  onChange={(e) => {
                                    const vp = settings.voice_presence || {} as any;
                                    setSettings({
                                      ...settings,
                                      voice_presence: {
                                        ...vp,
                                        openwakeword: {
                                          ...(vp.openwakeword || {} as any),
                                          threshold: parseFloat(e.target.value)
                                        }
                                      }
                                    });
                                  }}
                                />
                                <div className="field-hint">
                                  Set high enough to avoid false triggers, but low enough to catch your voice.
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {!setupStatus.isReady && (
                    <p className="settings-help warning" style={{ marginTop: "1rem", color: "var(--gold-soft)" }}>
                      ⚠️ Zayn will only wake locally after all required steps are green or ready.
                    </p>
                  )}
                  
                  {setupStatus.isReady && (
                    <div className="full-flow-test" style={{ marginTop: "1.5rem", padding: "12px", border: "1px solid var(--green-soft)", borderRadius: "8px", background: "rgba(94, 213, 168, 0.05)" }}>
                      <strong>Ready to run</strong>
                      <p className="settings-help">
                        Real local detection is available. You can also test the full interaction loop (Wake → Greet → Listen).
                      </p>
                      <button 
                        type="button" 
                        className="btn btn-sm btn-primary" 
                        style={{ marginTop: "0.5rem" }}
                        onClick={() => {
                          // This will trigger the global in_app_wake flow if enabled
                          const vp = settings.voice_presence || {} as any;
                          setSettings({
                            ...settings,
                            voice_presence: {
                              ...vp,
                              enabled: true,
                              mode: "in_app_wake"
                            }
                          });
                          onClose();
                        }}
                      >
                        Enable & Exit Setup
                      </button>
                    </div>
                  )}
                </div>
              )}

              {settings.voice_presence?.wake_provider === "porcupine_web" && (
                <div className="settings-sub-section" style={{ marginTop: "1rem" }}>
                  <strong>Porcupine Web Configuration</strong>
                  <p className="settings-help">
                    Optional Picovoice path. Requires a Picovoice AccessKey and a Web .ppn keyword model file.
                  </p>
                  
                  <div className="settings-grid">
                    <label className="settings-field">
                      <span className="field-label">Picovoice AccessKey</span>
                      <div className="field-group-row">
                        <input
                          type="password"
                          className="field"
                          placeholder={settings.voice_presence.porcupine?.access_key_configured ? "********" : "Enter AccessKey"}
                          onBlur={(e) => {
                            if (e.target.value) {
                              updatePicovoiceKey(e.target.value).then(() => {
                                loadSettings();
                                e.target.value = "";
                              }).catch(console.error);
                            }
                          }}
                        />
                        {settings.voice_presence.porcupine?.access_key_configured && (
                          <button 
                            type="button" 
                            className="btn btn-sm"
                            onClick={() => deletePicovoiceKey().then(() => loadSettings())}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="field-hint">
                        Porcupine Web is optional and requires Picovoice Console setup.
                      </div>
                    </label>

                    <label className="settings-field">
                      <span className="field-label">Keyword Model (.ppn)</span>
                      <div className="field-group-row">
                        <input
                          type="text"
                          className="field"
                          value={settings.voice_presence.porcupine?.keyword_model_label || "No model uploaded"}
                          disabled
                        />
                        <button 
                          type="button" 
                          className="btn btn-sm"
                          onClick={() => {
                            const input = document.createElement("input");
                            input.type = "file";
                            input.accept = ".ppn";
                            input.onchange = (e) => {
                              const file = (e.target as HTMLInputElement).files?.[0];
                              if (file) {
                                uploadKeywordModel(file).then(() => loadSettings()).catch(console.error);
                              }
                            };
                            input.click();
                          }}
                        >
                          {settings.voice_presence.porcupine?.keyword_model_configured ? "Change" : "Upload"}
                        </button>
                        {settings.voice_presence.porcupine?.keyword_model_configured && (
                          <button 
                            type="button" 
                            className="btn btn-sm"
                            onClick={() => deleteKeywordModel().then(() => loadSettings())}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="field-hint">
                        Upload your "Hey Zayn" Web .ppn model file if you already use Picovoice.
                      </div>
                    </label>

                    <label className="settings-field">
                      <span className="field-label">Sensitivity ({settings.voice_presence?.porcupine?.sensitivity ?? 0.5})</span>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.1"
                        className="field"
                        style={{ padding: 0 }}
                        value={settings.voice_presence?.porcupine?.sensitivity ?? 0.5}
                        onChange={(e) => {
                          const vp = settings.voice_presence || {
                            enabled: false,
                            mode: "push_to_talk",
                            wake_provider: "manual_test",
                            wake_phrase: "Hey Zayn",
                            greeting_style: "casual",
                            spoken_acknowledgements_enabled: true,
                            spoken_progress_enabled: true,
                            followup_listening_enabled: true,
                            transcript_preview_required: true,
                            store_audio: false,
                            store_transcript_previews: true,
                            store_full_voice_transcripts: false,
                            local_wake_detection_enabled: false,
                            global_wake: {
                              enabled: false,
                              pause_when_speaking: true,
                              keep_app_alive_in_menu_bar: false,
                              show_menu_bar_status: true,
                              start_at_login: {
                                enabled: false,
                                launch_mode: "menu_bar_only",
                                requires_explicit_global_wake_for_listening: true
                              },
                              no_command_buffering: true
                            },
                          };
                          setSettings({
                            ...settings,
                            voice_presence: {
                              ...vp,
                              porcupine: {
                                ...(vp.porcupine || {
                                  access_key: "",
                                  keyword_model_path: "",
                                  keyword_model_label: "",
                                  keyword_model_configured: false,
                                  access_key_configured: false,
                                  sensitivity: 0.5
                                }),
                                sensitivity: parseFloat(e.target.value)
                              }
                            }
                          });
                        }}
                      />
                      <div className="field-hint">
                        Higher values make it easier to trigger but may cause false positives.
                      </div>
                    </label>
                  </div>

                  <div className="provider-status-row" style={{ marginTop: "1rem" }}>
                    <span>Provider Status:</span>
                    {settings.voice_presence.porcupine?.access_key_configured && settings.voice_presence.porcupine?.keyword_model_configured ? (
                      <span className="status-badge status-ready">Ready to listen</span>
                    ) : (
                      <span className="status-badge status-warning">Picovoice setup required</span>
                    )}
                  </div>
                </div>
              )}

              {settings.voice_presence?.enabled && settings.voice_presence.mode === "in_app_wake" && (
                <div className="settings-sub-section" style={{ marginTop: "1rem" }}>
                  <strong>Voice Command Flow Test</strong>
                  <p className="settings-help">
                    Trigger a wake detection event. Zayn will greet you, listen for a command via your selected mic, and show a transcript preview.
                  </p>
                  <button
                    type="button"
                    className="btn btn-sm btn-accent"
                    onClick={() => {
                      import("../voice/manualWakeProvider").then(m => m.manualWakeTestProvider.triggerWake());
                    }}
                  >
                    Simulate "Hey Zayn"
                  </button>
                </div>
              )}

              <div className="settings-sub-section" style={{ marginTop: "1rem" }}>
                <strong>Conversation Mode</strong>
                <p className="settings-help">
                  Conversation sessions keep Zayn listening for reviewed follow-ups after spoken results. Each turn still stops at transcript review before routing.
                </p>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.conversation_mode?.enabled ?? true}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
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
                  <span>Enable Conversation Mode foundation</span>
                </label>
                <label className="settings-field compact">
                  <span className="field-label">Default turn behavior</span>
                  <select
                    className="field"
                    value={settings.voice_presence?.conversation_mode?.default_mode ?? "single_turn"}
                    onChange={(e) => {
                      const defaultMode = e.target.value as "single_turn" | "conversation";
                      const vp = settings.voice_presence || {} as any;
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...vp,
                          followup_listening_enabled: defaultMode === "conversation" ? true : vp.followup_listening_enabled,
                          conversation_mode: {
                            ...(vp.conversation_mode || {} as any),
                            default_mode: defaultMode,
                            keep_listening_after_result: defaultMode === "conversation",
                          },
                        },
                      });
                    }}
                  >
                    <option value="single_turn">Single command</option>
                    <option value="conversation">Conversation session</option>
                  </select>
                </label>
                <div className="settings-grid">
                  <label className="settings-field compact">
                    <span className="field-label">Max turns per session</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="field"
                      value={settings.voice_presence?.conversation_mode?.max_turns_per_session ?? 8}
                      onChange={(e) => {
                        const vp = settings.voice_presence || {} as any;
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...vp,
                            conversation_mode: {
                              ...(vp.conversation_mode || {} as any),
                              max_turns_per_session: Number(e.target.value),
                            },
                          },
                        });
                      }}
                    />
                  </label>
                  <label className="settings-field compact">
                    <span className="field-label">Follow-up timeout (ms)</span>
                    <input
                      type="number"
                      min={3000}
                      max={30000}
                      step={500}
                      className="field"
                      value={settings.voice_presence?.conversation_mode?.followup_timeout_ms ?? 6000}
                      onChange={(e) => {
                        const vp = settings.voice_presence || {} as any;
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
                <strong>Conversation Memory (CM-4)</strong>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.conversation_mode?.memory?.keep_session_context_enabled ?? true}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
                      const cm = vp.conversation_mode || {} as any;
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...vp,
                          conversation_mode: {
                            ...cm,
                            memory: {
                              ...(cm.memory || {} as any),
                              keep_session_context_enabled: e.target.checked,
                            },
                          },
                        },
                      });
                    }}
                  />
                  <span>Keep session context enabled (Topic & follow-up memory)</span>
                </label>
                <div className="settings-grid">
                  <label className="settings-field compact">
                    <span className="field-label">Max remembered turns</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      className="field"
                      value={settings.voice_presence?.conversation_mode?.memory?.max_remembered_turns ?? 8}
                      onChange={(e) => {
                        const vp = settings.voice_presence || {} as any;
                        const cm = vp.conversation_mode || {} as any;
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...vp,
                            conversation_mode: {
                              ...cm,
                              memory: {
                                ...(cm.memory || {} as any),
                                max_remembered_turns: Number(e.target.value),
                              },
                            },
                          },
                        });
                      }}
                    />
                  </label>
                </div>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.conversation_mode?.memory?.clear_context_at_session_end ?? true}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
                      const cm = vp.conversation_mode || {} as any;
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...vp,
                          conversation_mode: {
                            ...cm,
                            memory: {
                              ...(cm.memory || {} as any),
                              clear_context_at_session_end: e.target.checked,
                            },
                          },
                        },
                      });
                    }}
                  />
                  <span>Clear context at session end</span>
                </label>

                <div className="settings-section-divider" />
                <strong>Study Mode (CM-6)</strong>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.conversation_mode?.study_mode?.enabled ?? true}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
                      const cm = vp.conversation_mode || {} as any;
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...vp,
                          conversation_mode: {
                            ...cm,
                            study_mode: {
                              ...(cm.study_mode || {} as any),
                              enabled: e.target.checked,
                            },
                          },
                        },
                      });
                    }}
                  />
                  <span>Enable conversational study mode (Interactive quizzes)</span>
                </label>

                <div className="settings-section-divider" />
                <strong>Global Wake / Menu Bar (GW-7)</strong>
                
                {settings.voice_presence?.global_wake?.enabled && (
                  <div className="settings-status-box" style={{ marginBottom: "1rem" }}>
                    <div className="status-item">
                      <span className="status-label">Background Status:</span>
                      <span className={`status-value ${setupStatus.isReady ? "text-success" : "text-warning"}`}>
                        {setupStatus.isReady ? "Active (Local Only)" : "Setup Needed"}
                      </span>
                    </div>
                    {!setupStatus.isReady && (
                      <div className="status-hint">
                        Zayn needs models and microphone permission to listen in the background.
                      </div>
                    )}
                    
                    <div className="settings-diagnostics" style={{ marginTop: "8px", borderTop: "1px solid rgba(203, 169, 92, 0.1)", paddingTop: "8px" }}>
                       <div style={{ fontSize: "10px", color: "var(--gold-soft)", fontWeight: 600, marginBottom: "4px", textTransform: "uppercase" }}>Reliability & Diagnostics</div>
                       <div className="status-item compact">
                         <span className="status-label">Active Model:</span>
                         <span className="status-value">{wakePresence?.diagnostics.activeModelLabel || "None"}</span>
                       </div>
                       <div className="status-item compact">
                         <span className="status-label">Model Type:</span>
                         <span className="status-value">{wakePresence?.diagnostics.activeModelType === "hey_zayn" ? "Real Hey Zayn" : wakePresence?.diagnostics.activeModelType === "prototype" ? "Prototype" : "Custom/Jarvis"}</span>
                       </div>
                       <div className="status-item compact">
                         <span className="status-label">Last Wake:</span>
                         <span className="status-value">{wakePresence?.diagnostics.lastWakeAt ? new Date(wakePresence.diagnostics.lastWakeAt).toLocaleTimeString() : "Never"}</span>
                       </div>
                       <div className="status-item compact">
                         <span className="status-label">Focus Attempts:</span>
                         <span className="status-value">{wakePresence?.diagnostics.focusAttemptCount ?? 0}</span>
                       </div>
                       <div className="status-item compact">
                         <span className="status-label">Suppressions:</span>
                         <span className="status-value">{wakePresence?.diagnostics.duplicateSuppressionCount ?? 0}</span>
                       </div>
                       {wakePresence?.diagnostics.lastIgnoredReason && (
                         <div className="status-item compact">
                           <span className="status-label">Last Ignored:</span>
                           <span className="status-value text-warning">{wakePresence.diagnostics.lastIgnoredReason.replace(/_/g, " ")}</span>
                         </div>
                       )}
                       <div style={{ marginTop: "8px" }}>
                         <button 
                           type="button" 
                           className="btn btn-xs btn-ghost"
                           onClick={() => {
                             if (onSimulateWake) onSimulateWake();
                             else showMainWindow().catch(console.error);
                             console.log("[Zayn] Simulated wake event");
                           }}
                         >
                           Simulate Background Wake
                         </button>
                       </div>
                    </div>
                  </div>
                )}

                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.global_wake?.enabled ?? false}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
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
                  <span>Enable background wake word detection</span>
                </label>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.global_wake?.keep_app_alive_in_menu_bar ?? false}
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
                <div className="settings-hint" style={{ fontSize: "11px", color: "var(--text-dim)", marginTop: "4px" }}>
                  <strong>Privacy:</strong> Wake detection stays 100% local. Zayn does not record your command until the app is visible. No command buffering.
                </div>

                <div className="settings-section-divider" />
                <strong>Start Zayn at Login</strong>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.global_wake?.start_at_login?.enabled ?? false}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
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
                        const mode = gw.start_at_login?.launch_mode || "menu_bar_only";
                        enableStartAtLogin(mode).catch(console.error);
                      } else {
                        disableStartAtLogin().catch(console.error);
                      }
                    }}
                  />
                  <span>Start Zayn automatically after login</span>
                </label>
                {autostartEnabled !== null && (
                  <div className="status-item compact" style={{ paddingLeft: "26px", marginBottom: "8px" }}>
                    <span className="status-label">OS Status:</span>
                    <span className="status-value">{autostartEnabled ? "Registered" : "Not registered"}</span>
                  </div>
                )}
                <div className="settings-grid">
                  <label className="settings-field">
                    <span className="field-label">Launch Mode</span>
                    <select
                      className="field"
                      value={settings.voice_presence?.global_wake?.start_at_login?.launch_mode || "menu_bar_only"}
                      onChange={(e) => {
                        const vp = settings.voice_presence || {} as any;
                        const gw = vp.global_wake || {} as any;
                        const newMode = e.target.value as any;
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...vp,
                            global_wake: {
                              ...gw,
                              start_at_login: {
                                ...(gw.start_at_login || {} as any),
                                launch_mode: newMode,
                              },
                            },
                          },
                        });
                        // Re-register with new args if enabled
                        if (gw.start_at_login?.enabled) {
                          enableStartAtLogin(newMode).catch(console.error);
                        }
                      }}
                    >
                      <option value="menu_bar_only">Menu bar only (Hidden window)</option>
                      <option value="restore_window">Restore workspace window</option>
                    </select>
                  </label>
                </div>
                <div className="settings-hint" style={{ fontSize: "11px", color: "var(--text-dim)", marginTop: "4px" }}>
                  Starts Zayn in the menu bar after login. It does not record commands. Background wake only runs if you separately enable it above.
                </div>

                <div className="settings-section-divider" />
                <strong>Hands-Free Read-Only</strong>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.conversation_mode?.hands_free_read_only_enabled ?? false}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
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
                <p className="settings-help">
                  When enabled, Zayn can continue automatically for clearly read-only questions after a short transcript review countdown. Saves, tasks, Obsidian, settings, external actions, and anything uncertain still require confirmation.
                </p>
                <label className="settings-field compact">
                  <span className="field-label">Read-only review countdown (ms)</span>
                  <input
                    type="number"
                    min={1000}
                    max={10000}
                    step={500}
                    className="field"
                    value={settings.voice_presence?.conversation_mode?.hands_free_review_countdown_ms ?? 3000}
                    onChange={(e) => {
                      const vp = settings.voice_presence || {} as any;
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...vp,
                          conversation_mode: {
                            ...(vp.conversation_mode || {} as any),
                            hands_free_review_countdown_ms: Number(e.target.value),
                          },
                        },
                      });
                    }}
                  />
                </label>
                <div className="conversation-safety-list">
                  <span>Read-only auto-reply only</span>
                  <span>Transcript preview required</span>
                  <span>Writes still require confirmation</span>
                  <span>Full hands-free actions are not enabled</span>
                  <span>Say “stop” or “go to sleep” to end</span>
                  <span>Global/background wake is future only</span>
                </div>

                <div className="settings-sub-section nested">
                  <strong>Natural Turn-Taking</strong>
                  <p className="settings-help">
                    Zayn can pause, stop speaking, and continue the session. Full voice barge-in is planned later after echo and feedback handling is safe.
                  </p>
                  <label className="settings-checkbox">
                    <input
                      type="checkbox"
                      checked={settings.voice_presence?.conversation_mode?.turn_taking_enabled ?? true}
                      onChange={(e) => {
                        const vp = settings.voice_presence || {} as any;
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...vp,
                            conversation_mode: {
                              ...(vp.conversation_mode || {} as any),
                              turn_taking_enabled: e.target.checked,
                            },
                          },
                        });
                      }}
                    />
                    <span>Enable natural turn-taking</span>
                  </label>
                  <div className="settings-grid">
                    <label className="settings-field compact">
                      <span className="field-label">Follow-up delay after speaking (ms)</span>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        step={100}
                        className="field"
                        value={settings.voice_presence?.conversation_mode?.followup_listen_after_speaking_ms ?? 500}
                        onChange={(e) => {
                          const vp = settings.voice_presence || {} as any;
                          setSettings({
                            ...settings,
                            voice_presence: {
                              ...vp,
                              conversation_mode: {
                                ...(vp.conversation_mode || {} as any),
                                followup_listen_after_speaking_ms: Number(e.target.value),
                              },
                            },
                          });
                        }}
                      />
                    </label>
                    <label className="settings-field compact">
                      <span className="field-label">Follow-up idle timeout (ms)</span>
                      <input
                        type="number"
                        min={3000}
                        max={30000}
                        step={500}
                        className="field"
                        value={settings.voice_presence?.conversation_mode?.followup_idle_timeout_ms ?? 10000}
                        onChange={(e) => {
                          const vp = settings.voice_presence || {} as any;
                          setSettings({
                            ...settings,
                            voice_presence: {
                              ...vp,
                              conversation_mode: {
                                ...(vp.conversation_mode || {} as any),
                                followup_idle_timeout_ms: Number(e.target.value),
                              },
                            },
                          });
                        }}
                      />
                    </label>
                  </div>
                  <label className="settings-checkbox">
                    <input
                      type="checkbox"
                      checked={settings.voice_presence?.conversation_mode?.pause_words_enabled ?? true}
                      onChange={(e) => {
                        const vp = settings.voice_presence || {} as any;
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...vp,
                            conversation_mode: {
                              ...(vp.conversation_mode || {} as any),
                              pause_words_enabled: e.target.checked,
                            },
                          },
                        });
                      }}
                    />
                    <span>Pause words: wait, hold on, pause</span>
                  </label>
                  <label className="settings-checkbox">
                    <input
                      type="checkbox"
                      checked={settings.voice_presence?.conversation_mode?.interruption_controls_enabled ?? true}
                      onChange={(e) => {
                        const vp = settings.voice_presence || {} as any;
                        setSettings({
                          ...settings,
                          voice_presence: {
                            ...vp,
                            conversation_mode: {
                              ...(vp.conversation_mode || {} as any),
                              interruption_controls_enabled: e.target.checked,
                            },
                          },
                        });
                      }}
                    />
                    <span>Show stop-speaking controls</span>
                  </label>
                  <div className="conversation-safety-list">
                    <span>Barge-in mode: stop button only</span>
                    <span>True barge-in locked off</span>
                    <span>No open mic while Zayn speaks</span>
                  </div>
                </div>
              </div>

              <div className="settings-sub-section" style={{ marginTop: "1rem" }}>
                <strong>Spoken Responses</strong>
                <p className="settings-help">
                  Zayn now uses short verbal feedback for the wake-word and command loop.
                </p>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.spoken_acknowledgements_enabled ?? true}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...(settings.voice_presence || {} as any),
                          spoken_acknowledgements_enabled: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Short wake greetings and acknowledgements (Active)</span>
                </label>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.spoken_progress_enabled ?? true}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...(settings.voice_presence || {} as any),
                          spoken_progress_enabled: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Spoken progress and confirmation updates (Active)</span>
                </label>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.followup_listening_enabled ?? true}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...(settings.voice_presence || {} as any),
                          followup_listening_enabled: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Follow-up listening (Experimental)</span>
                </label>
                <div className="field-hint" style={{ marginLeft: "1.5rem", marginBottom: "1rem" }}>
                  After Zayn speaks a short result, he can listen briefly for a follow-up. Follow-up commands still show a transcript preview before anything runs.
                </div>
              </div>

              <div className="settings-sub-section" style={{ marginTop: "1rem" }}>
                <strong>Voice Privacy & Safety</strong>
                <label className="settings-checkbox">
                  <input type="checkbox" checked={true} disabled />
                  <span>Transcript preview required (Locked ON)</span>
                </label>
                <label className="settings-checkbox">
                  <input type="checkbox" checked={true} disabled />
                  <span>Cloud transcription only after wake (Locked ON)</span>
                </label>
                <label className="settings-checkbox">
                  <input type="checkbox" checked={false} disabled />
                  <span>Always-streaming cloud mic (Unavailable)</span>
                </label>
                <p className="settings-help" style={{ marginTop: "0.5rem" }}>
                  Zayn only transcribes audio locally or sends it to your configured provider *after* an explicit wake or click.
                </p>
                <label className="settings-checkbox" style={{ marginTop: "0.5rem" }}>
                  <input
                    type="checkbox"
                    checked={settings.voice_presence?.store_audio ?? false}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        voice_presence: {
                          ...(settings.voice_presence || {} as any),
                          store_audio: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Store raw audio recordings locally (Default OFF)</span>
                </label>
              </div>
            </section>

            <section className="settings-section" data-settings-section="advanced privacy actions permissions">
              <h3 className="settings-section-title">
                Actions &amp; Permissions
              </h3>
              <p className="settings-help">
                Zayn can run read-only and navigation actions smoothly. Anything
                that writes to tasks, Obsidian, project memory, or external
                systems remains confirmation-first or unavailable.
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
                      onChange={(e) =>
                        void handleUpdateActionPermission("readOnlyAutoRun", e.target.checked)
                      }
                    />
                    <span>Run read-only actions without confirmation.</span>
                  </label>
                  <label className="settings-checkbox-row">
                    <input
                      type="checkbox"
                      checked={actionPermissions.navigationAutoRun}
                      onChange={(e) =>
                        void handleUpdateActionPermission("navigationAutoRun", e.target.checked)
                      }
                    />
                    <span>Run navigation actions without confirmation.</span>
                  </label>
                  <label className="settings-checkbox-row">
                    <input
                      type="checkbox"
                      checked={actionPermissions.storeActionHistory}
                      onChange={(e) =>
                        void handleUpdateActionPermission("storeActionHistory", e.target.checked)
                      }
                    />
                    <span>Keep local action history.</span>
                  </label>
                  <label className="settings-checkbox-row">
                    <input
                      type="checkbox"
                      checked={actionPermissions.storeCommandTextPreview}
                      onChange={(e) =>
                        void handleUpdateActionPermission("storeCommandTextPreview", e.target.checked)
                      }
                    />
                    <span>Store short command previews in history.</span>
                  </label>
                </div>
              )}

              <div className="locked-action-rules" aria-label="Locked action safety rules">
                {lockedActionRules.map((rule) => (
                  <span key={rule.key}>
                    {rule.label}
                  </span>
                ))}
              </div>

              <div className="action-history-panel">
                <div className="action-history-head">
                  <div>
                    <strong>Recent Zayn activity</strong>
                    <small>Stored locally, truncated, and redacted.</small>
                  </div>
                  <div className="action-history-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleRefreshActionHistory}
                    >
                      Refresh
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleClearActionHistory}
                      disabled={!actionHistory.length}
                    >
                      Clear history
                    </button>
                  </div>
                </div>
                {actionHistory.length ? (
                  <div className="action-history-list">
                    {actionHistory.slice(0, 8).map((record) => (
                      <div className="action-history-item" key={record.id ?? record.planId}>
                        <div>
                          <strong>{record.actionTitle || record.actionId}</strong>
                          <span>{record.summary}</span>
                        </div>
                        <small>
                          {record.status} · {record.decision.replace(/_/g, " ")} · {record.source}
                        </small>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="settings-help">
                    No action history yet. Ask Zayn a question or run a quick
                    action to see local audit entries here.
                  </p>
                )}
              </div>
              {actionSettingsMessage && (
                <p className="test-result">{actionSettingsMessage}</p>
              )}
            </section>

            {/* LLM provider */}
            <section className="settings-section" data-settings-section="models">
              <h3 className="settings-section-title">
                Brain · Models
              </h3>
              <p className="settings-help">
                Zayn uses DeepSeek Pro for serious reasoning and DeepSeek Flash
                for fast routing, extraction, and short summaries. Deterministic
                routing remains available even when model keys are missing.
              </p>
              {modelRolesStatus && (
                <div className="brain-role-grid">
                  {modelRolesStatus.roles
                    .filter((role) => [
                      "serious_reasoning",
                      "fast_routing",
                      "document_explanation",
                      "project_synthesis",
                      "fallback_deterministic",
                    ].includes(role.role))
                    .map((role) => (
                      <div className="brain-role-card" key={role.role}>
                        <div>
                          <strong>{role.display_label}</strong>
                          <span>{role.preferred_label}</span>
                        </div>
                        <small className={`brain-role-status brain-role-${role.status}`}>
                          {role.status === "configured" ? "Configured" : role.status}
                        </small>
                        <p>{role.user_message}</p>
                      </div>
                    ))}
                </div>
              )}
              <div className="settings-grid">
                <label className="settings-field">
                  <span className="field-label">Provider</span>
                  <select
                    className="field"
                    value={providerId}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        llm: applyProviderDefaults(
                          settings.llm,
                          e.target.value,
                        ),
                      })
                    }
                  >
                    {PROVIDERS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="settings-field">
                  <span className="field-label">Model</span>
                  <input
                    type="text"
                    className="field"
                    placeholder="Paste the exact model name from your provider"
                    value={settings.llm.model}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        llm: { ...settings.llm, model: e.target.value },
                      })
                    }
                  />
                </label>
              </div>

              <p className="settings-help">
                Zayn now uses provider-specific request formats. Enter the
                exact model name from your provider dashboard, then test the
                connection before using Ask or Study.
              </p>

              {providerId === "custom" && (
                <label className="settings-field">
                  <span className="field-label">Base URL (custom only)</span>
                  <input
                    type="text"
                    className="field"
                    placeholder="https://api.example.com/v1"
                    value={settings.llm.base_url}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        llm: { ...settings.llm, base_url: e.target.value },
                      })
                    }
                  />
                </label>
              )}

              <label className="settings-field">
                <span className="field-label">
                  API Key
                  {settings.llm.api_key_configured && (
                    <span className="field-badge">Configured</span>
                  )}
                </span>
                <input
                  type="password"
                  className="field"
                  placeholder={
                    settings.llm.api_key_configured
                      ? "•••••••• (leave blank to keep existing)"
                      : "Enter API key"
                  }
                  value={settings.llm.api_key || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      llm: { ...settings.llm, api_key: e.target.value },
                    })
                  }
                />
              </label>

              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced provider test
                </summary>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleTestLlm}
                  >
                    Test assistant
                  </button>
                  {testLlmResult && (
                    <span className="test-result">{testLlmResult}</span>
                  )}
                  {llmErrorDetails && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleCopyLlmError}
                    >
                      Copy error details
                    </button>
                  )}
                </div>
              </details>
            </section>

            {/* Knowledge Weaving */}
            <section className="settings-section" data-settings-section="models obsidian">
              <h3 className="settings-section-title">
                AI · Knowledge Weaving
              </h3>
              <p className="settings-help">
                Knowledge Weaving uses DeepSeek as a structured synthesis
                worker to turn selected passages and Zayn answers into clean,
                connected Obsidian notes. Zayn always previews before writing.
              </p>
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
              <div className="settings-grid">
                <label className="settings-field">
                  <span className="field-label">
                    DeepSeek API Key
                    {settings.knowledge_weaving?.deepseek_api_key_configured && (
                      <span className="field-badge">Configured</span>
                    )}
                    {!settings.knowledge_weaving?.deepseek_api_key_configured
                      && !settings.knowledge_weaving?.deepseek_api_key
                      && settings.llm?.provider === "deepseek"
                      && settings.llm?.api_key_configured && (
                      <span className="field-badge">Using Assistant key</span>
                    )}
                  </span>
                  <input
                    type="password"
                    className="field"
                    placeholder={
                      settings.knowledge_weaving?.deepseek_api_key_configured
                        ? "•••••••• (leave blank to keep existing)"
                        : settings.llm?.provider === "deepseek" && settings.llm?.api_key_configured
                          ? "Auto: reusing your Assistant DeepSeek key"
                          : "Enter DeepSeek API key (sk-...)"
                    }
                    value={settings.knowledge_weaving?.deepseek_api_key || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        knowledge_weaving: {
                          ...settings.knowledge_weaving,
                          deepseek_api_key: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">DeepSeek model</span>
                  <input
                    type="text"
                    className="field"
                    value={settings.knowledge_weaving?.deepseek_model ?? "deepseek-chat"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        knowledge_weaving: {
                          ...settings.knowledge_weaving,
                          deepseek_model: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">DeepSeek base URL</span>
                  <input
                    type="text"
                    className="field"
                    value={settings.knowledge_weaving?.deepseek_base_url ?? "https://api.deepseek.com/v1"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        knowledge_weaving: {
                          ...settings.knowledge_weaving,
                          deepseek_base_url: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              </div>
              <label className="checkbox-line">
                <input
                  type="checkbox"
                  checked={settings.knowledge_weaving?.require_preview ?? true}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      knowledge_weaving: {
                        ...settings.knowledge_weaving,
                        require_preview: e.target.checked,
                      },
                    })
                  }
                />
                <span>Require preview before writing</span>
              </label>
              <label className="checkbox-line">
                <input
                  type="checkbox"
                  checked={settings.knowledge_weaving?.auto_global_notes ?? false}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      knowledge_weaving: {
                        ...settings.knowledge_weaving,
                        auto_global_notes: e.target.checked,
                      },
                    })
                  }
                />
                <span>Allow automatic global knowledge notes</span>
              </label>
              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced DeepSeek test
                </summary>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleTestKnowledgeWeaving}
                  >
                    Test DeepSeek
                  </button>
                  {testWeavingResult && (
                    <span className="test-result">{testWeavingResult}</span>
                  )}
                </div>
              </details>
            </section>

            {/* Learning profiles */}
            <section className="settings-section" data-settings-section="privacy advanced">
              <h3 className="settings-section-title">
                Zayn · Learning Profiles
              </h3>
              <p className="settings-help">
                Zayn uses these private Markdown profiles silently to shape
                explanations, drills, notes, and source-checking. The profile
                text is not shown here.
              </p>
              <label className="settings-field">
                <span className="field-label">Default learning lens</span>
                <select
                  className="field"
                  value={settings.learning_profiles.default_learning_profile}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      learning_profiles: {
                        ...settings.learning_profiles,
                        default_learning_profile:
                          e.target.value as LearningProfileId,
                      },
                    })
                  }
                >
                  <option value="deep_learning">Deep Learning</option>
                  <option value="academic_study">Academic Study</option>
                </select>
              </label>
              <div className="settings-grid">
                <label className="settings-field">
                  <span className="field-label">Deep Learning path</span>
                  <input
                    type="text"
                    className="field"
                    placeholder="Auto: ~/Library/Application Support/com.zayn/data/learning_profiles/deeplearning.md"
                    value={settings.learning_profiles.deep_learning_path}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        learning_profiles: {
                          ...settings.learning_profiles,
                          deep_learning_path: e.target.value,
                        },
                      })
                    }
                  />
                </label>
                <label className="settings-field">
                  <span className="field-label">Academic Study path</span>
                  <input
                    type="text"
                    className="field"
                    placeholder="Auto: ~/Library/Application Support/com.zayn/data/learning_profiles/academicstudy.md"
                    value={settings.learning_profiles.academic_study_path}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        learning_profiles: {
                          ...settings.learning_profiles,
                          academic_study_path: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              </div>
              {learningProfileStatus && (
                <div className="diagnostics-card">
                  <div className="diagnostics-grid">
                    {Object.values(learningProfileStatus.profiles).map((profile) => (
                      <Fragment key={profile.id}>
                        <span>{profile.label}</span>
                        <strong>
                          {profile.loaded
                            ? `Found (${profile.char_count} chars)`
                            : "Not found"}
                          <br />
                          <span className="diagnostics-path">{profile.path}</span>
                        </strong>
                      </Fragment>
                    ))}
                  </div>
                </div>
              )}
              <div className="test-line">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleRefreshLearningProfiles}
                >
                  Refresh profiles
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleSaveLearningProfileSettings}
                >
                  Save learning profiles
                </button>
                {learningProfileMessage && (
                  <span className="test-result">{learningProfileMessage}</span>
                )}
              </div>
            </section>

            {/* Global personal context */}
            <section className="settings-section" data-settings-section="privacy">
              <h3 className="settings-section-title">
                Zayn · Personal Context
              </h3>
              <p className="settings-help">
                Zayn can use <code>working_with_salim.md</code> silently as a
                global guide for how to work with you. The file content is not
                shown here.
              </p>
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
                <span>Use global personal context</span>
              </label>
              <label className="settings-field">
                <span className="field-label">working_with_salim.md path</span>
                <input
                  type="text"
                  className="field"
                  placeholder="Auto: ~/Library/Application Support/com.zayn/data/personal_context/working_with_salim.md"
                  value={settings.personal_context.working_with_salim_path}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      personal_context: {
                        ...settings.personal_context,
                        working_with_salim_path: e.target.value,
                      },
                    })
                  }
                />
              </label>
              {personalContextStatus && (
                <div className="diagnostics-card">
                  <div className="diagnostics-grid">
                    <span>{personalContextStatus.label}</span>
                    <strong>
                      {!personalContextStatus.enabled
                        ? "Disabled"
                        : personalContextStatus.loaded
                          ? `Found (${personalContextStatus.char_count} chars)`
                          : "Not found"}
                      <br />
                      <span className="diagnostics-path">
                        {personalContextStatus.path}
                      </span>
                    </strong>
                  </div>
                </div>
              )}
              <div className="test-line">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleRefreshPersonalContext}
                >
                  Refresh context
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleSavePersonalContextSettings}
                >
                  Save personal context
                </button>
                {personalContextMessage && (
                  <span className="test-result">{personalContextMessage}</span>
                )}
              </div>
            </section>

            <section className="settings-section" data-settings-section="privacy advanced">
              <h3 className="settings-section-title">Apple Integrations</h3>
              <p className="settings-help">
                Zayn can read local Apple Calendar and Reminders context for
                planning. Creating external reminders or calendar events still
                requires explicit confirmation.
              </p>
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
                  <span>Include Calendar in Morning Briefing</span>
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
                  <span>Include Reminders in Morning Briefing</span>
                </label>
              </div>
              {appleStatus && (
                <div className="diagnostics-card">
                  <div className="diagnostics-grid">
                    <span>Apple Calendar</span>
                    <strong>{appleStatus.calendar.permission_state}<br /><span className="diagnostics-path">{appleStatus.calendar.message}</span></strong>
                    <span>Apple Reminders</span>
                    <strong>{appleStatus.reminders.permission_state}<br /><span className="diagnostics-path">{appleStatus.reminders.message}</span></strong>
                  </div>
                </div>
              )}
              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced Apple access check
                </summary>
                <div className="test-line">
                  <button type="button" className="btn btn-sm" onClick={handleRefreshAppleStatus}>
                    Test Apple access
                  </button>
                  <span className="settings-help">
                    macOS may ask for permission. Enable access in System Settings → Privacy &amp; Security if needed.
                  </span>
                </div>
              </details>
            </section>

            {/* Docling */}
            <section className="settings-section" data-settings-section="parsing advanced">
              <h3 className="settings-section-title">
                Advanced Layout Parser · Docling
              </h3>
              <p className="settings-help">
                Zayn automatically looks for Docling at{" "}
                <code>~/.venvs/zayn-docling/bin/python</code>. Use the Clean
                panel’s Set up Advanced Parser button to create it; this field
                is only for a manual override if automatic setup fails.
              </p>
              <label className="settings-field">
                <span className="field-label">
                  Docling Python path override
                </span>
                <input
                  type="text"
                  className="field"
                  placeholder="Leave blank to use ~/.venvs/zayn-docling/bin/python"
                  value={settings.docling.python_path}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      docling: {
                        ...settings.docling,
                        python_path: e.target.value,
                      },
                    })
                  }
                />
              </label>
              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced worker test
                </summary>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleTestDocling}
                  >
                    Test worker path
                  </button>
                  {testDoclingResult && (
                    <span className="test-result">{testDoclingResult}</span>
                  )}
                </div>
              </details>
            </section>

            {/* Mistral OCR */}
            <section className="settings-section" data-settings-section="parsing advanced">
              <h3 className="settings-section-title">
                OCR / Cloud · Mistral
              </h3>
              <p className="settings-help">
                Cloud Advanced parsing sends selected PDF pages to Mistral OCR.
                Zayn asks before paid parsing and estimates cost first.
              </p>
              <label className="settings-toggle">
                <input
                  type="checkbox"
                  checked={settings.mistral_ocr?.enabled ?? false}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      mistral_ocr: {
                        ...(settings.mistral_ocr ?? {
                          api_key: "",
                          model: "mistral-ocr-latest",
                          enabled: false,
                        }),
                        enabled: e.target.checked,
                      },
                    })
                  }
                />
                <span>Enable Mistral OCR</span>
              </label>
              <label className="settings-field">
                <span className="field-label">Mistral API key</span>
                <input
                  type="password"
                  className="field"
                  placeholder={
                    settings.mistral_ocr?.api_key_configured
                      ? "Key saved — leave blank to keep it"
                      : "mistral API key"
                  }
                  value={settings.mistral_ocr?.api_key || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      mistral_ocr: {
                        ...(settings.mistral_ocr ?? {
                          enabled: false,
                          model: "mistral-ocr-latest",
                        }),
                        api_key: e.target.value,
                      },
                    })
                  }
                />
              </label>
              <label className="settings-field">
                <span className="field-label">OCR model</span>
                <input
                  type="text"
                  className="field"
                  value={settings.mistral_ocr?.model || "mistral-ocr-latest"}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      mistral_ocr: {
                        ...(settings.mistral_ocr ?? {
                          enabled: false,
                          api_key: "",
                        }),
                        model: e.target.value,
                      },
                    })
                  }
                />
              </label>
              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced OCR connection test
                </summary>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleTestMistralOcr}
                  >
                    Test Mistral connection
                  </button>
                  {testMistralResult && (
                    <span className="test-result">{testMistralResult}</span>
                  )}
                </div>
              </details>
            </section>

            {/* TTS diagnostics */}
            <details className="settings-section diagnostics-section" data-settings-section="tts voice advanced">
              <summary className="settings-section-title diagnostics-summary">
                TTS Diagnostics
              </summary>

              <div className="diagnostics-mode">
                <div>
                  <strong>
                    Current mode: {ttsStatus?.provider_label ?? "Zayn Voice"}
                  </strong>
                  <span>
                    Azure Ollie is the default live-reading voice. Chatterbox
                    remains available as an experimental local provider.
                  </span>
                </div>
              </div>

              <div className="diagnostics-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleRefreshTtsStatus}
                  disabled={isRefreshingTtsStatus}
                >
                  {isRefreshingTtsStatus ? "Refreshing..." : "Refresh TTS status"}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleRunBenchmark}
                  disabled={isBenchmarking}
                >
                  {isBenchmarking ? "Benchmarking..." : "Run short TTS benchmark"}
                </button>
              </div>

              {ttsStatus && (
                <div className="diagnostics-card">
                  <div className="diagnostics-card-title">TTS Status</div>
                  <div className="diagnostics-grid">
                    <span>Provider</span>
                    <strong>{ttsStatus.provider_label}</strong>
                    <span>Voice</span>
                    <strong>{ttsStatus.voice}</strong>
                    <span>Azure key</span>
                    <strong>
                      {ttsStatus.azure_speech?.api_key_configured
                        ? "Configured"
                        : "Missing"}
                    </strong>
                    <span>Voice profile</span>
                    <strong>{ttsStatus.voice_profile_ready ? "Ready" : "Needs setup"}</strong>
                    <span>English reference</span>
                    <strong>
                      {ttsStatus.voice_profile.english_reference_exists
                        ? "Present"
                        : "Missing"}
                    </strong>
                    <span>Arabic reference</span>
                    <strong>
                      {ttsStatus.voice_profile.arabic_reference_exists
                        ? "Present"
                        : "Missing"}
                    </strong>
                    <span>Configured device</span>
                    <strong>{ttsStatus.configured_device}</strong>
                    <span>Resolved device</span>
                    <strong>{ttsStatus.resolved_device}</strong>
                    <span>English model</span>
                    <strong>{ttsStatus.english_model_loaded ? "Loaded" : "Not loaded"}</strong>
                    <span>Arabic model</span>
                    <strong>{ttsStatus.arabic_model_loaded ? "Loaded" : "Not loaded"}</strong>
                    <span>Data dir</span>
                    <strong className="diagnostics-path">{ttsStatus.data_dir}</strong>
                  </div>
                </div>
              )}

              {ttsStatusMessage && (
                <div className="inline-error">{ttsStatusMessage}</div>
              )}

              {visibleDiagnostic ? (
                <div className="diagnostics-card">
                  <div className="diagnostics-card-title">Latest Timing</div>
                  <div className="diagnostics-grid">
                    <span>Device</span>
                    <strong>{visibleDiagnostic.timings.resolved_device}</strong>
                    <span>Configured device</span>
                    <strong>{visibleDiagnostic.timings.configured_device}</strong>
                    <span>Cache</span>
                    <strong>{visibleDiagnostic.cached ? "hit" : "miss"}</strong>
                    <span>Model</span>
                    <strong>{visibleDiagnostic.timings.model_class}</strong>
                    <span>Provider</span>
                    <strong>{visibleDiagnostic.timings.provider ?? "n/a"}</strong>
                    <span>Voice</span>
                    <strong>{visibleDiagnostic.timings.voice ?? "n/a"}</strong>
                    <span>Language</span>
                    <strong>{visibleDiagnostic.timings.language}</strong>
                    <span>Text length</span>
                    <strong>{visibleDiagnostic.timings.text_chars} chars</strong>
                    <span>Model load</span>
                    <strong>{ms(visibleDiagnostic.timings.model_load_ms)}</strong>
                    <span>Generation</span>
                    <strong>{ms(visibleDiagnostic.timings.generation_ms)}</strong>
                    <span>Save</span>
                    <strong>{ms(visibleDiagnostic.timings.save_ms)}</strong>
                    <span>Total</span>
                    <strong>{ms(visibleDiagnostic.timings.total_ms)}</strong>
                    <span>Audio duration</span>
                    <strong>{ms(visibleDiagnostic.timings.audio_duration_ms)}</strong>
                    <span>Real-time factor</span>
                    <strong>
                      {visibleDiagnostic.timings.real_time_factor ?? "n/a"}
                    </strong>
                  </div>
                  <div className="diagnostics-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleCopyDiagnostics(visibleDiagnostic)}
                    >
                      Copy diagnostics
                    </button>
                    {copyMessage && (
                      <span className="test-result">{copyMessage}</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="diagnostics-empty">
                  Play an uncached segment to collect diagnostics.
                </div>
              )}

              {ttsDiagnosticsHistory.length > 0 && (
                <div className="diagnostics-history">
                  <div className="diagnostics-card-title">
                    Recent playback timings
                  </div>
                  {ttsDiagnosticsHistory.slice(0, 5).map((entry) => (
                    <div
                      className="diagnostics-history-row"
                      key={`${entry.timestamp}-${entry.segment_id}`}
                    >
                      <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                      <span>{entry.cached ? "cache hit" : "cache miss"}</span>
                      <span>{entry.timings.resolved_device}</span>
                      <span>{entry.timings.provider ?? "tts"}</span>
                      <strong>{ms(entry.timings.total_ms)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </details>

            {/* Export / Obsidian */}
            <section className="settings-section" data-settings-section="obsidian">
              <h3 className="settings-section-title">Export &amp; Obsidian</h3>
              <label className="settings-field">
                <span className="field-label">
                  Markdown export directory (fallback)
                </span>
                <input
                  type="text"
                  className="field"
                  value={settings.exports.markdown_export_dir}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      exports: {
                        ...settings.exports,
                        markdown_export_dir: e.target.value,
                      },
                    })
                  }
                />
              </label>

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

              <div
                className="settings-grid"
                style={{ opacity: settings.exports.write_to_obsidian ? 1 : 0.5 }}
              >
                <label className="settings-field">
                  <span className="field-label">Obsidian vault path</span>
                  <input
                    type="text"
                    className="field"
                    placeholder="e.g. /Users/name/Documents/Obsidian"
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
                <label className="settings-field">
                  <span className="field-label">Legacy root folder (optional)</span>
                  <input
                    type="text"
                    className="field"
                    placeholder="Leave blank for a clean vault"
                    disabled={!settings.exports.write_to_obsidian}
                    value={settings.exports.obsidian_root_folder}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        exports: {
                          ...settings.exports,
                          obsidian_root_folder: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              </div>

              <label className="settings-check">
                <input
                  type="checkbox"
                  checked={settings.exports.overwrite_existing}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      exports: {
                        ...settings.exports,
                        overwrite_existing: e.target.checked,
                      },
                    })
                  }
                />
                <span>
                  Overwrite existing Markdown files (otherwise new files get a
                  numeric suffix)
                </span>
              </label>

              <p className="settings-help">
                Obsidian is kept as a learning vault, not an internal app
                database. Zayn writes source notes, woven notes, and artifacts
                when you deliberately create them. Conversations, memory,
                activity, task ledgers, and queue JSON stay in App Support by
                default.
              </p>

              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced mirror options
                </summary>
                <div className="settings-grid">
                  {[
                    ["mirror_conversations", "Mirror raw conversations"],
                    ["mirror_workspace_memory", "Mirror workspace memory"],
                    ["mirror_activity", "Mirror activity history"],
                    ["mirror_tasks", "Mirror tasks"],
                    ["mirror_learning_traces", "Mirror miss lists / drills"],
                    ["mirror_weaving_queue", "Mirror weaving queue"],
                  ].map(([key, label]) => (
                    <label className="checkbox-line" key={key}>
                      <input
                        type="checkbox"
                        checked={Boolean(settings.exports[key as keyof typeof settings.exports])}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            exports: {
                              ...settings.exports,
                              [key]: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </details>

              <details className="diagnostics-section">
                <summary className="diagnostics-summary">
                  Advanced vault checks
                </summary>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleTestExport}
                  >
                    Test export path
                  </button>
                  {testExportResult && (
                    <span className="test-result">{testExportResult}</span>
                  )}
                </div>
                <div className="test-line">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handlePreviewObsidianCleanup}
                  >
                    Scan generated clutter
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={handleRunObsidianCleanup}
                  >
                    Archive generated clutter
                  </button>
                  {obsidianCleanupResult && (
                    <span className="test-result">{obsidianCleanupResult}</span>
                  )}
                </div>
              </details>
            </section>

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
