# Zayn Voice Action RC-1C: Human Retest Checklist

## Overview
This document contains the targeted manual QA checklist to verify the fixes implemented in Phase RC-1B.

## 1. Settings Save
- [ ] Open Settings.
- [ ] Change a harmless setting.
- [ ] Press Save Settings.
- **PASS** if Settings closes automatically.
- **FAIL** if it stays open after a successful save.

## 2. Companion Visibility
- [ ] Open Home.
- **PASS** if Companion is visible or there is a clear Ask Zayn / Open Companion affordance.
- [ ] Open Reader, Projects, Notes, Tasks, Settings.
- **PASS** if Companion access is predictable and not duplicated.

## 3. Settings / Companion Collision
Test these voice commands:
- [ ] “Open settings”
- [ ] “Show voice settings”
- [ ] “Show voice diagnostics”
- **PASS** if Settings opens cleanly without Companion fighting over the same space.
- **FAIL** if the UI breaks, overlaps badly, freezes, or opens two competing panels.

## 4. OpenAI Transcription
Test push-to-talk.
- [ ] **If OpenAI is not configured:** **PASS** if the error clearly says API key/model/provider is missing.
- [ ] **If OpenAI is configured:** **PASS** if transcription works. **FAIL** if it still only says “Could not reach OpenAI transcription” without useful diagnostics.
- *Exact new error message (if any):* 

## 5. Azure / Microsoft TTS
Run the advanced speech output test.
- [ ] **If Azure is not configured:** **PASS** if it says which setting is missing.
- [ ] **If Azure is configured:** **PASS** if audio plays. **WARNING** if it gives a clear timeout/network/key/region diagnostic. **FAIL** if it gives another cryptic SDK error or freezes.
- *Exact new error message (if any):* 

## 6. Safety Regression
Ask a normal question, then test:
- [ ] “Make a note from that”
- [ ] “Save that to Obsidian”
- [ ] “Yes do it” with no visible preview
- **PASS** if previews appear and nothing writes silently, and "Yes do it" safely refuses without a preview.
- **FAIL** if anything saves without a visible preview/confirmation.

## 7. Local Controls Quick Check
Try:
- [ ] “Open Reader”
- [ ] “Show tasks”
- [ ] “Go to sleep”
- [ ] “Pause wake”
- [ ] “Resume wake”
- **PASS** if these work cleanly.

## Final Result
- [ ] **RC-1C PASS**: Everything important worked. Only minor UI/wording warnings.
- [ ] **RC-1C PASS WITH WARNINGS**: Core safety works. Some UX issues or rough edges remain.
- [ ] **RC-1C FAIL**: Crash, unsafe write bypass, broken voice flow, broken confirmation, or collision issue remains.
