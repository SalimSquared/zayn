import { useState, useEffect } from "react";
import type { LocalSettings } from "../types";
import { getSettings, updateSettings, testLlmSettings, testDoclingSettings, testExportPath } from "../api/client";
import { messageOf } from "../format";

interface AppSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const PROVIDERS = [
  { id: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1", models: ["gpt-4o", "gpt-4o-mini", "gpt-3.5-turbo"] },
  { id: "anthropic", name: "Claude (Anthropic)", baseUrl: "https://api.anthropic.com/v1", models: ["claude-3-5-sonnet-20240620", "claude-3-opus-20240229", "claude-3-haiku-20240307"] },
  { id: "deepseek", name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", models: ["deepseek-chat", "deepseek-coder"] },
  { id: "custom", name: "Custom / OpenAI-compatible", baseUrl: "", models: [] }
];

export function AppSettingsModal({ isOpen, onClose }: AppSettingsModalProps) {
  const [settings, setSettings] = useState<LocalSettings | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Test states
  const [testLlmResult, setTestLlmResult] = useState<string | null>(null);
  const [testDoclingResult, setTestDoclingResult] = useState<string | null>(null);
  const [testExportResult, setTestExportResult] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadSettings();
    } else {
      // clear status when closed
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
      setSettings(data);
    } catch (err) {
      setError("Failed to load settings: " + messageOf(err));
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;

    setIsSaving(true);
    setError(null);
    setSuccess(null);
    
    // Create a copy without the read-only flag
    const payload = JSON.parse(JSON.stringify(settings));
    delete payload.llm.api_key_configured;
    
    // If api key is empty, don't send it so we don't accidentally blank it out
    // unless they really want to blank it
    if (!payload.llm.api_key) {
       delete payload.llm.api_key;
    }

    try {
      const data = await updateSettings(payload);
      setSettings(data);
      setSuccess("Settings saved successfully.");
      
      // Auto dismiss success
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTestLlm() {
    try {
      setTestLlmResult("Testing...");
      const res = await testLlmSettings();
      if (res.status === "ok") setTestLlmResult("✅ Assistant is configured and ready.");
      else setTestLlmResult("❌ " + res.detail);
    } catch (err) {
      setTestLlmResult("❌ " + messageOf(err));
    }
  }

  async function handleTestDocling() {
    try {
      setTestDoclingResult("Testing...");
      const res = await testDoclingSettings();
      if (res.status === "ok") setTestDoclingResult("✅ Docling worker path is valid.");
      else setTestDoclingResult("❌ " + res.detail);
    } catch (err) {
      setTestDoclingResult("❌ " + messageOf(err));
    }
  }

  async function handleTestExport() {
    try {
      setTestExportResult("Testing...");
      const res = await testExportPath();
      if (res.status === "ok") setTestExportResult(`✅ Writable path: ${res.path}`);
      else setTestExportResult("❌ " + res.detail);
    } catch (err) {
      setTestExportResult("❌ " + messageOf(err));
    }
  }

  if (!isOpen || !settings) return null;

  return (
    <div style={{
      position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: "rgba(0,0,0,0.5)", zIndex: 1000,
      display: "flex", justifyContent: "center", alignItems: "center"
    }}>
      <div style={{
        backgroundColor: "#fff", width: "90%", maxWidth: "600px",
        maxHeight: "90vh", overflowY: "auto", borderRadius: "8px",
        boxShadow: "0 4px 12px rgba(0,0,0,0.15)", display: "flex", flexDirection: "column"
      }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #eaeaea", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem", color: "#333" }}>Zayn Settings</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: "1.5rem", cursor: "pointer", color: "#666" }}>×</button>
        </div>

        <form onSubmit={handleSave} style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "24px" }}>
          
          {/* LLM Section */}
          <section>
            <h3 style={{ margin: "0 0 12px 0", fontSize: "1rem", color: "#444", borderBottom: "1px solid #eee", paddingBottom: "4px" }}>Assistant / LLM Provider</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <label>
                <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>Provider</div>
                <select
                  className="parser-select" style={{ width: "100%", padding: "6px" }}
                  value={PROVIDERS.find(p => p.id === settings.llm.provider) ? settings.llm.provider : "custom"}
                  onChange={e => {
                    const p = PROVIDERS.find(prov => prov.id === e.target.value);
                    if (p && p.id !== "custom") {
                      setSettings({...settings, llm: {...settings.llm, provider: p.id, base_url: p.baseUrl, model: p.models[0] || ""}});
                    } else {
                      setSettings({...settings, llm: {...settings.llm, provider: "custom", base_url: ""}});
                    }
                  }}
                >
                  {PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              
              <label>
                <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>Model</div>
                {(() => {
                  const selectedProvider = PROVIDERS.find(p => p.id === settings.llm.provider) || PROVIDERS.find(p => p.id === "custom")!;
                  if (selectedProvider.models.length > 0) {
                    return (
                      <select
                        className="parser-select" style={{ width: "100%", padding: "6px" }}
                        value={settings.llm.model}
                        onChange={e => setSettings({...settings, llm: {...settings.llm, model: e.target.value}})}
                      >
                        {selectedProvider.models.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    );
                  }
                  return (
                    <input 
                      type="text" className="parser-select" style={{ width: "100%", padding: "6px" }}
                      value={settings.llm.model} 
                      onChange={e => setSettings({...settings, llm: {...settings.llm, model: e.target.value}})} 
                    />
                  );
                })()}
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>Base URL</div>
                <input 
                  type="text" className="parser-select" style={{ width: "100%", padding: "6px" }}
                  value={settings.llm.base_url} 
                  onChange={e => setSettings({...settings, llm: {...settings.llm, base_url: e.target.value}})} 
                />
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>
                  API Key {settings.llm.api_key_configured && <span style={{color: "green", fontWeight: "bold"}}>(Configured)</span>}
                </div>
                <input 
                  type="password" className="parser-select" style={{ width: "100%", padding: "6px" }}
                  placeholder={settings.llm.api_key_configured ? "•••••••• (Leave blank to keep existing)" : "Enter API key"}
                  value={settings.llm.api_key || ""} 
                  onChange={e => setSettings({...settings, llm: {...settings.llm, api_key: e.target.value}})} 
                />
              </label>
            </div>
            <div style={{ marginTop: "8px", display: "flex", gap: "8px", alignItems: "center" }}>
              <button type="button" className="upload-btn" onClick={handleTestLlm} style={{ padding: "4px 8px", fontSize: "0.8rem" }}>Test Assistant</button>
              {testLlmResult && <span style={{ fontSize: "0.8rem" }}>{testLlmResult}</span>}
            </div>
          </section>

          {/* Docling Section */}
          <section>
            <h3 style={{ margin: "0 0 12px 0", fontSize: "1rem", color: "#444", borderBottom: "1px solid #eee", paddingBottom: "4px" }}>Advanced Layout Parser (Docling)</h3>
            <label style={{ display: "block" }}>
              <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>Docling Python Path (Isolated Worker)</div>
              <input 
                type="text" className="parser-select" style={{ width: "100%", padding: "6px" }}
                placeholder="e.g. /Users/name/.venvs/zayn-docling/bin/python"
                value={settings.docling.python_path} 
                onChange={e => setSettings({...settings, docling: {...settings.docling, python_path: e.target.value}})} 
              />
            </label>
            <div style={{ marginTop: "8px", display: "flex", gap: "8px", alignItems: "center" }}>
              <button type="button" className="upload-btn" onClick={handleTestDocling} style={{ padding: "4px 8px", fontSize: "0.8rem" }}>Test Worker Path</button>
              {testDoclingResult && <span style={{ fontSize: "0.8rem" }}>{testDoclingResult}</span>}
            </div>
          </section>

          {/* Exports / Obsidian Section */}
          <section>
            <h3 style={{ margin: "0 0 12px 0", fontSize: "1rem", color: "#444", borderBottom: "1px solid #eee", paddingBottom: "4px" }}>Export &amp; Obsidian</h3>
            
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "12px" }}>
              <label>
                <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>Markdown Export Directory (Fallback)</div>
                <input 
                  type="text" className="parser-select" style={{ width: "100%", padding: "6px" }}
                  value={settings.exports.markdown_export_dir} 
                  onChange={e => setSettings({...settings, exports: {...settings.exports, markdown_export_dir: e.target.value}})} 
                />
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input 
                  type="checkbox" 
                  checked={settings.exports.write_to_obsidian} 
                  onChange={e => setSettings({...settings, exports: {...settings.exports, write_to_obsidian: e.target.checked}})} 
                />
                <span style={{ fontSize: "0.9rem", fontWeight: "bold" }}>Write directly to Obsidian Vault</span>
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "12px", opacity: settings.exports.write_to_obsidian ? 1 : 0.5 }}>
                <label>
                  <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>Obsidian Vault Path</div>
                  <input 
                    type="text" className="parser-select" style={{ width: "100%", padding: "6px" }}
                    placeholder="e.g. /Users/name/Documents/Obsidian"
                    disabled={!settings.exports.write_to_obsidian}
                    value={settings.exports.obsidian_vault_path} 
                    onChange={e => setSettings({...settings, exports: {...settings.exports, obsidian_vault_path: e.target.value}})} 
                  />
                </label>
                <label>
                  <div style={{ fontSize: "0.8rem", color: "#666", marginBottom: "4px" }}>Root Folder</div>
                  <input 
                    type="text" className="parser-select" style={{ width: "100%", padding: "6px" }}
                    disabled={!settings.exports.write_to_obsidian}
                    value={settings.exports.obsidian_root_folder} 
                    onChange={e => setSettings({...settings, exports: {...settings.exports, obsidian_root_folder: e.target.value}})} 
                  />
                </label>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input 
                  type="checkbox" 
                  checked={settings.exports.overwrite_existing} 
                  onChange={e => setSettings({...settings, exports: {...settings.exports, overwrite_existing: e.target.checked}})} 
                />
                <span style={{ fontSize: "0.85rem" }}>Overwrite existing markdown files (if unchecked, creates new files with numeric suffixes)</span>
              </label>
            </div>
            <div style={{ marginTop: "8px", display: "flex", gap: "8px", alignItems: "center" }}>
              <button type="button" className="upload-btn" onClick={handleTestExport} style={{ padding: "4px 8px", fontSize: "0.8rem" }}>Test Export Path</button>
              {testExportResult && <span style={{ fontSize: "0.8rem" }}>{testExportResult}</span>}
            </div>
          </section>

          {error && <div style={{ color: "#d9534f", fontSize: "0.85rem", padding: "8px", backgroundColor: "#fdf0ef", borderRadius: "4px" }}>{error}</div>}
          {success && <div style={{ color: "#4caf50", fontSize: "0.85rem", padding: "8px", backgroundColor: "#e8f5e9", borderRadius: "4px" }}>{success}</div>}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", borderTop: "1px solid #eaeaea", paddingTop: "16px" }}>
            <button type="button" className="upload-btn" onClick={onClose} style={{ padding: "8px 16px" }}>Close</button>
            <button type="submit" className="apply-btn" disabled={isSaving} style={{ padding: "8px 24px" }}>
              {isSaving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}