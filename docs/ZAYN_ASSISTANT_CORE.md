# Zayn Assistant Core

Zayn Assistant Core is the foundation for Zayn becoming a personal assistant
rather than only a document chat surface.

## Context Hierarchy

Zayn now separates several kinds of context:

- `working_with_salim.md`: global personal context for how to work with Salim
  generally.
- `deeplearning.md`: deep research and intellectual learning lens.
- `academicstudy.md`: school and technical study learning lens.
- document memory: what matters in the current document workspace.
- conversation memory: what matters in the current thread.
- tasks/actions: local next steps Zayn can propose or help track.

The global personal context is broader than the learning profiles. It is about
Salim's operating style, preferences, goals, and how Zayn should support him
across contexts.

## Personal Context Loading

Zayn looks for `working_with_salim.md` in this order:

1. explicit local settings path
2. App Support:
   - `~/Library/Application Support/com.zayn/data/personal_context/working_with_salim.md`
3. configured Obsidian vault legacy fallbacks:
   - `{vault}/Zayn System/working_with_salim.md`
   - `{vault}/Zayn System/Personal Context/working_with_salim.md`
   - `{vault}/working_with_salim.md`
4. repo/dev fallback if the file exists

Status endpoints report whether the file was found, its path, character count,
and last modified time. They do not return the full profile text.

## Prompt Behavior

When available and enabled, the global personal context is included in the
system prompt with an instruction to use it silently:

- shape helpfulness, tone, prioritization, and awareness of Salim's goals
- do not quote or reveal the profile unless Salim explicitly asks
- do not let it override truthfulness, safety, or the current request

Learning profiles remain document/workspace lenses. They guide teaching style,
drills, notes, and source-checking. The personal context guides broader
assistant behavior.

## Assistant Router

`engine/assistant/router.py` uses lightweight heuristics before prompt building.
It detects:

- planning/today/focus questions
- Obsidian search requests
- task/follow-up/action language
- quiz/drill/miss-list requests
- document/selected-passage requests
- notes/artifact/save-output requests
- personal-context questions such as “given how I work”

The router returns intent labels and a bounded context bundle. It does not call
an LLM and does not expose router internals in the UI.

## Tool Trace

Assistant responses can now include a safe collapsed trace showing which broad
context/tool categories Zayn used. This is transparency, not debugging noise.
The trace only contains counts and booleans: document segments, thread memory,
personal context used, learning lens id, task count, weak point count, Obsidian
result count, and action proposal count. It never includes raw prompts, API
keys, or private profile text.

## Context Bundle

The assistant context bundle can contain:

- global personal context
- selected learning profile content
- document context
- conversation summary
- recent messages
- relevant open tasks
- weak points and queued drills
- Obsidian search results
- briefing context
- proposed action types

Context is limited so Zayn does not dump the entire workspace into every
request.

## Obsidian Search In Chat

When the user asks to search notes or check Obsidian, Zayn searches the
configured vault with local keyword search. Results are added to prompt context
as local note titles and paths, not web citations or fabricated academic
sources.

If the vault is missing or not configured, Zayn can explain that directly.

## Action Philosophy

Zayn can propose local actions such as:

- create task
- create follow-up
- save note
- save artifact
- create weak point
- create drill item

Local tasks and follow-ups still require confirmation. Higher-risk future
actions such as email, calendar events, deleting data, or external services
must require explicit confirmation and a stricter permission layer.

## Privacy Model

Zayn does not commit or mirror private context files. It does not expose full
personal profile text in the UI or status endpoints. Private context may be sent
to the configured LLM only as part of an assistant request, according to the
user's local provider settings.

## Future Path Toward Jarvis

1. global personal context
2. tool/context router
3. local action confirmation
4. personal integrations such as Calendar/Reminders
5. push-to-talk
6. realtime voice mode with cost and privacy controls

## Execution History and Apple Routing

Zayn now has an activity ledger for confirmed actions, task changes, searches, briefings, and Apple integration executions. Router hints can include activity history, Apple Calendar, and Apple Reminders when the user asks planning, schedule, reminder, or "what did you do" questions. Creation of external Apple items remains confirmation-gated.
