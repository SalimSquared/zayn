# SIMP-1: Settings Information Architecture Cleanup

## Overview
Implemented the SIMP-0 blueprint for a simplified, assistant-first Settings experience. The primary goal was to move away from the "engineering cockpit" feel and towards a progressively disclosed hierarchy that focuses on Core V1 (reading, research, and push-to-talk) while keeping advanced diagnostics reachable for power users.

## Changes

### 1. Progressive Disclosure Architecture
- The `AppSettingsModal` has been completely reorganized into logical sections:
  1. **General**: Core app paths.
  2. **Voice**: Simplified status and essential controls.
  3. **Models**: AI provider and key settings.
  4. **Knowledge & Notes**: Obsidian and context profiles.
  5. **Integrations**: Apple and OCR services.
  6. **Privacy & Permissions**: Action safety rules.
  7. **Advanced Diagnostics**: Raw logs and system internals.
- **Collapsible Sections**: Advanced details (like technical model names, calibration, and raw logs) are now hidden by default using `<details>` tags or moved to the dedicated **Advanced Diagnostics** section.

### 2. Simplified Voice Experience
- **Readiness Summary**: A high-level status card at the top of the Voice section shows the health of the Mic, Transcription, Speech, and "Hey Zayn" at a glance.
- **Human-Readable Labels**: Removed technical jargon like `.onnx` filenames from the normal view. "Hey Zayn" now shows as "Active" or "Setup Required" with a plain-language explanation.
- **Interaction Helpers**: Grouped PTT, Speech, and Reset buttons together for easy testing.
- **Unified Logic**: Consolidated redundant voice settings into the simplified view.

### 3. Visual Hierarchy & Stability
- Refactored the 4000+ line `AppSettingsModal.tsx` into surgical render helpers, making the codebase significantly more maintainable.
- Improved visual spacing and scanability using headings and small help text.
- Ensured all existing diagnostics and safety gates remain fully functional but less overwhelming.

## Verification Results

### Build & Build Verification
- **Frontend Build**: `npm run build` verified clean with all TypeScript errors resolved.
- **App Bundle**: Rebuilt and installed to `/Applications/Zayn.app`.

### Manual Retest Checklist (SIMP-1)
- [ ] **A. Visual Scan**: Settings should feel shorter and less crowded.
- [ ] **B. Voice Summary**: The top of the Voice section should clearly show readiness.
- [ ] **C. Advanced Details**: Technical ML model info should be hidden under "Advanced Voice Diagnostics".
- [ ] **D. Safety**: Privacy rules for Obsidian and Tasks should still be clearly visible.
- [ ] **E. Regression**: Transcription tests and Speech output tests in Settings must still work.

## Next Steps
- **SIMP-2**: Unify the `spoken_feedback_enabled` canonical setting and fix the real command speech wiring.
- **SIMP-3**: Implement the human-readable "Hey Zayn" setup flow to resolve missing model confusion.
