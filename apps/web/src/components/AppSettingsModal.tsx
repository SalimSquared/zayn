// The application settings modal — LLM provider, the Docling worker path,
// and Markdown / Obsidian export options. Local-first; everything is stored
// in the backend settings file.

import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import type { LocalSettings } from "../types";
import {
  getSettings,
  updateSettings,
  testLlmSettings,
  testDoclingSettings,
  testExportPath,
} from "../api/client";
import { messageOf } from "../format";

interface AppSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ModelOption = {
  id: string;
  name: string;
  useCase: string;
  inputCost: number;
  outputCost: number;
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
      {
        id: "claude-sonnet-4-6",
        name: "Claude Sonnet 4.6",
        useCase: "Best Value / Coding",
        inputCost: 3.0,
        outputCost: 15.0,
      },
      {
        id: "claude-opus-4-7",
        name: "Claude Opus 4.7",
        useCase: "Deep Research",
        inputCost: 5.0,
        outputCost: 25.0,
      },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    models: [
      {
        id: "deepseek-v4-pro",
        name: "DeepSeek V4 Pro",
        useCase: "Open-weight Flagship",
        inputCost: 0.44,
        outputCost: 3.48,
      },
      {
        id: "deepseek-v4-flash",
        name: "DeepSeek V4 Flash",
        useCase: "Background Tasks",
        inputCost: 0.14,
        outputCost: 0.28,
      },
    ],
  },
  {
    id: "google",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    models: [
      {
        id: "gemini-3.1-pro",
        name: "Gemini 3.1 Pro",
        useCase: "Best Value Flagship / Multimodal",
        inputCost: 2.0,
        outputCost: 12.0,
      },
    ],
  },
  { id: "custom", name: "Custom / OpenAI-compatible", baseUrl: "", models: [] },
];

function findProvider(providerId: string): ProviderOption | undefined {
  return PROVIDERS.find((p) => p.id === providerId);
}

function findModel(
  provider: ProviderOption,
  modelId: string,
): ModelOption | undefined {
  return provider.models.find((m) => m.id === modelId);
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
  const modelStillValid = provider.models.some((m) => m.id === llm.model);
  const model = modelStillValid ? llm.model : (provider.models[0]?.id ?? "");
  return { ...llm, provider: provider.id, base_url: provider.baseUrl, model };
}

export function AppSettingsModal({ isOpen, onClose }: AppSettingsModalProps) {
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [testLlmResult, setTestLlmResult] = useState<string | null>(null);
  const [testDoclingResult, setTestDoclingResult] = useState<string | null>(
    null,
  );
  const [testExportResult, setTestExportResult] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadSettings();
    } else {
      setTestLlmResult(null);
      setTestDoclingResult(null);
      setTestExportResult(null);
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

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

    try {
      const data = await updateSettings(payload);
      setSettings(data);
      setSuccess("Settings saved.");
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTestLlm() {
    try {
      setTestLlmResult("Testing…");
      const res = await testLlmSettings();
      if (res.status === "ok")
        setTestLlmResult("✅ Assistant is configured and ready.");
      else setTestLlmResult("❌ " + res.detail);
    } catch (err) {
      setTestLlmResult("❌ " + messageOf(err));
    }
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

  if (!isOpen || !settings) return null;

  const providerId = resolveProviderId(settings.llm.provider);
  const selectedProvider = findProvider(providerId) ?? findProvider("custom")!;
  const selectedModel = findModel(selectedProvider, settings.llm.model);

  return (
    <div
      className="modal-scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2 className="modal-title">Zayn Settings</h2>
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
            {/* LLM provider */}
            <section className="settings-section">
              <h3 className="settings-section-title">
                Assistant · LLM Provider
              </h3>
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
                  {selectedProvider.models.length > 0 ? (
                    <select
                      className="field"
                      value={settings.llm.model}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          llm: { ...settings.llm, model: e.target.value },
                        })
                      }
                    >
                      {selectedProvider.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      className="field"
                      value={settings.llm.model}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          llm: { ...settings.llm, model: e.target.value },
                        })
                      }
                    />
                  )}
                </label>
              </div>

              {selectedModel && (
                <div className="model-card">
                  <div className="model-card-name">{selectedModel.name}</div>
                  <div className="model-card-use">{selectedModel.useCase}</div>
                  <div className="model-card-cost">
                    Output <strong>${selectedModel.outputCost.toFixed(2)}</strong>{" "}
                    / 1M tokens
                    <span className="model-card-input">
                      {" "}
                      · Input ${selectedModel.inputCost.toFixed(2)} / 1M
                    </span>
                  </div>
                </div>
              )}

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
              </div>
            </section>

            {/* Docling */}
            <section className="settings-section">
              <h3 className="settings-section-title">
                Advanced Layout Parser · Docling
              </h3>
              <label className="settings-field">
                <span className="field-label">
                  Docling Python path (isolated worker)
                </span>
                <input
                  type="text"
                  className="field"
                  placeholder="e.g. /Users/name/.venvs/zayn-docling/bin/python"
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
            </section>

            {/* Export / Obsidian */}
            <section className="settings-section">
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
                  <span className="field-label">Root folder</span>
                  <input
                    type="text"
                    className="field"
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
