# Zayn Daily Assistant & Local Briefings (VA-5)

## Goal
Add voice-driven daily assistant workflows that provide guidance, planning, and task management using only Zayn's local context. This phase makes Zayn a proactive daily companion without requiring external calendar or email integrations.

## Supported Daily Commands

### 1. Morning Briefing
- “Morning briefing” / “Give me a briefing”
- “What’s my day looking like?”
- “Briefing”

### 2. Daily Planning
- “Plan my day” / “Help me plan today”
- “Day plan”
- “Turn this plan into tasks” / “Make tasks from that plan”

### 3. Priority & Next Action
- “What should I work on next?” / “What’s next?”
- “Next task”
- “Review my tasks” / “Show my tasks”
- “What did I leave unfinished?”

### 4. Focus & Deep Work
- “Help me focus” / “Start a focus session”
- “Give me a focus plan”

### 5. Review & Reflection
- “Review today” / “End of day review”
- “How did I do today?”

## Local Context Sources
Briefings and plans are built using:
- **Local Tasks**: Overdue, due today, and high-priority items.
- **Active Project**: Current research goals and source work.
- **Active Document**: Current reading and study progress.
- **Pending Items**: Notes, tasks, or Obsidian previews awaiting review.

## Daily Briefing Structure
1. **Greeting**: Personalized local greeting.
2. **Task Summary**: Clear count of total, today's, and overdue tasks.
3. **Project Snapshot**: Current active project and active question.
4. **Suggested Next**: he single most important thing to do now.
5. **Pending Reviews**: Reminders of drafts needing attention.

## Next Action Logic (Priority)
1. **Pending Previews**: Review items blocking progress.
2. **Overdue/Today's Tasks**: Urgent local tasks.
3. **Active Project**: Continued research.
4. **Active Document**: Continued reading/study.
5. **Oldest Task**: Clearing the backlog.

## Safety & Hands-Free
- **Read-Only**: Briefings, plans, and next action identification are eligible for hands-free auto-execution.
- **Preview-First**: Turning a plan into tasks creates reviewed **Drafts**, never final tasks.
- **Honest Limitations**: Zayn explicitly states: “Calendar and email are not connected yet” if asked for external schedule information.
- **No Background Timers**: Focus sessions are presented as **Focus Plans** to avoid unmanaged background processes.

---
*Voice Action Pack VA-5 is complete. Ready for VA-6: Safety Audit.*
