# SIMP-2B: Companion Panel Simplification and Voice Control Visibility

## Problem Statement
The Companion panel has become an "engineering cockpit" that exposes too much internal telemetry (lifecycle stages, route confidence, deterministic flags). Additionally, critical voice controls like "Spoken Feedback" toggle and "Stop Speaking" are hard to find or inconsistent. Some UI elements have low contrast on the dark background.

## Objectives
1.  **Simplify Companion Panel**: Focus on the core interaction (You said / Zayn responded) and hide debug telemetry behind a "Details" section.
2.  **Explicit Voice Controls**:
    -   Make the "Spoken Feedback" toggle obvious in Settings.
    -   Ensure "Stop Speaking" is visible when audio is playing, regardless of "Conversation Mode" status.
3.  **Clean Completion State**: Remove transient "Thinking/Answering" statuses once a command is finished.
4.  **Improve Contrast**: Audit and fix low-contrast text elements.

## Proposed Information Architecture

### Companion Panel (Normal View)
-   **Header**: Zayn (Status: Ready/Speaking)
-   **Latest Interaction**:
    -   `You said`: "..."
    -   `Zayn`: "..." (Markdown response)
-   **Status Bar**: Complete · Spoken · Read-only
-   **Primary Controls**: [Stop Speaking] [Reset Voice State] [Voice Settings]
-   **Details (Collapsed)**:
    -   Route, Confidence, Surface, Plan Steps, possible action count.

### Settings → Voice (Simple View)
-   **Prominent Toggle**: "Speak short command results" (On/Off).
-   **Status card**: Clear health check.

## Implementation Steps

### 1. Style Audit (apps/web/src/styles.css)
-   Identify low-contrast gold/brown text and increase brightness or change to white/soft green.
-   Add styles for the new "Details" collapsible section.

### 2. Companion Panel Refactor (apps/web/src/components/CompanionPanel.tsx)
-   Create a `Details` section using `<details>` and move lifecycle grids into it.
-   Simplify the status display to a single line of chips.
-   Ensure "Stop Speaking" is top-level when active.

### 3. Settings UI Cleanup (apps/web/src/components/AppSettingsModal.tsx)
-   Ensure the Spoken Feedback toggle uses a clear, high-contrast switch/toggle UI.
-   Add a descriptive help text that is easy to read.

### 4. Lifecycle Cleanup (apps/web/src/assistant/useZaynCommandController.ts)
-   Ensure `stage` correctly reaches `complete` and hides transient "routing/sending" indicators.

## Verification
-   "Open Reader" speaks.
-   Details are hidden by default.
-   Stop Speaking works and is visible.
-   Contrast is improved.
