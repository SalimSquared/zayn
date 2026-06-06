# Zayn Project Research Voice Workflows (VA-4)

## Goal
Expand Zayn's voice action layer to support granular, source-grounded research workflows within Projects. This phase enables users to query project state, analyze sources, find tensions, and prepare memory/Obsidian updates entirely through natural voice interaction.

## Supported Research Commands

### 1. Project & Question Context
- “What project am I in?” / “Open my project”
- “What are we trying to answer?” / “Show active question”
- “Answer the active question” / “Research answer”
- “Show Project Map” / “Show map”

### 2. Source Analysis
- “Summarize this source” / “Summarize active source”
- “What does this source say about [topic]?”
- “Show me the evidence” / “Cite the source”
- “Compare these sources” / “Compare my sources”

### 3. Deep Research Tools
- “Find tensions” / “What do the sources disagree on?”
- “Trace this term” / “Where does [term] show up?”
- “Find relevant sources for [topic]”

### 4. Memory & Knowledge Capture
- “Save synthesis to Obsidian” / “Turn synthesis into a project note”
- “Remember this in project” / “Save that to Working Memory”
- “Propose project memory” / “Extract memory”

## Context Resolution Rules
Research actions prioritize the following context:
1. **Active Project**: Required for all research tools.
2. **Active Question**: Used as the default goal for synthesis and evidence tools.
3. **Active Source**: Focused document within the project.
4. **Selected Text**: Used for term tracing or granular explanations.

## Source-Grounding & Evidence
- **Result Cards**: Research results include a list of sources used and a confidence note (e.g., “Based on 3 project sources”).
- **Evidence Snippets**: “Show evidence” extracts supporting segments from project sources and displays them in the Companion.
- **Honesty**: If no source support is found, Zayn explicitly states: “I couldn't find a direct source mention for that claim.”

## Multi-Step Planning (VA-3 Integration)
Added dedicated research plans:
- **"Compare and synthesize"**: Compare sources -> Create synthesis preview -> Prepare Obsidian note preview.
- **"Find tensions and task"**: Find tensions -> Propose follow-up tasks.
- **"Answer and save"**: Answer active question -> Prepare Obsidian note preview.
- **"Trace and save"**: Trace term -> Prepare note preview.

## Safety & Hands-Free
- **Read-Only**: Summaries, comparisons, and evidence discovery are allowed in hands-free mode.
- **Preview-Only**: Synthesis and memory updates prepare visible previews/proposals.
- **Gated**: Final writes to Obsidian or Project Memory require manual Apply or explicit confirmation. No silent writes.

---
*Voice Action Pack VA-4 is complete. Ready for VA-5: Daily Assistant Mode.*
