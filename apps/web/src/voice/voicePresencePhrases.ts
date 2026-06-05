/**
 * Static phrases for Zayn's Voice Presence.
 * These phrases are pre-defined to allow immediate, deterministic TTS caching
 * without waiting for DeepSeek intent routing.
 */

export const voicePresencePhrases = {
  wakeGreetings: [
    "Yeah?",
    "What's up?",
    "I'm here.",
    "Go ahead.",
    "Listening.",
    "Yes, Salim?",
    "How can I help?",
    "Ready.",
    "What do you need?",
    "I'm with you.",
    "Speak.",
    "Tell me.",
    "I'm on it.",
    "I'm listening.",
    "Right here."
  ],
  
  commandAcknowledgements: [
    "On it.",
    "Got it.",
    "Understood.",
    "Alright.",
    "Okay, let me check.",
    "Looking into that.",
    "One moment.",
    "Give me a second.",
    "Sure thing.",
    "I can do that."
  ],
  
  thinkingProgress: [
    "I'm searching the project sources...",
    "Comparing those documents now...",
    "Reading through that section...",
    "Putting together a preview...",
    "Almost there...",
    "Still looking...",
    "Tracing that term...",
    "Gathering the context...",
    "Reviewing your notes...",
    "Synthesizing the results..."
  ],
  
  clarificationConfirmation: [
    "I found it. Should I save this to Obsidian?",
    "I need one detail first. Which project?",
    "Do you want to apply this change?",
    "I've drafted the prompt. Ready to proceed?",
    "Just to be sure, should I overwrite the existing note?",
    "Which source did you want me to use?",
    "Please confirm on screen.",
    "Check the preview. Is that what you wanted?",
    "I need permission to do that.",
    "Can you clarify the destination?"
  ],
  
  completionError: [
    "Done.",
    "It's saved.",
    "Finished.",
    "All set.",
    "That's complete.",
    "I couldn't find anything on that.",
    "Something went wrong. Want me to try again?",
    "I don't have access to do that.",
    "That action failed.",
    "I hit a snag. Check the logs on screen."
  ],

  conversationStart: [
    "Conversation mode on.",
    "I'm with you.",
    "Go ahead.",
    "I'm listening."
  ],

  conversationFollowup: [
    "Anything else?",
    "What next?",
    "Go on.",
    "I'm still here."
  ],

  conversationEnding: [
    "Alright, I'll sleep.",
    "Got it, I'll stop listening.",
    "Okay, I'm here when you need me.",
    "Conversation ended."
  ],

  conversationPause: [
    "Paused.",
    "I'll wait.",
    "Got it."
  ],

  handsFreeContinuing: [
    "I'll answer that.",
    "That's read-only, I can handle it.",
    "I'm checking."
  ],

  handsFreeReviewRequired: [
    "I need you to review this first.",
    "That needs confirmation.",
    "I won't do that without approval."
  ],

  handsFreeCancelled: [
    "Canceled.",
    "No problem."
  ]
};
