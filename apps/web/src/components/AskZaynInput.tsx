import type { FormEvent } from "react";

interface AskZaynInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

const EXAMPLES = [
  "Open reader",
  "Explain the selected passage",
  "Summarize this project",
  "Read this aloud",
  "Open settings",
];

export function AskZaynInput({
  value,
  onChange,
  onSubmit,
}: AskZaynInputProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form className="ask-zayn" onSubmit={handleSubmit}>
      <label className="ask-zayn-label" htmlFor="ask-zayn-command">
        Ask Zayn
      </label>
      <div className="ask-zayn-row">
        <input
          id="ask-zayn-command"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Open reader, explain this passage, add task..."
          autoComplete="off"
        />
        <button type="submit" disabled={!value.trim()}>
          Ask
        </button>
      </div>
      <div className="ask-zayn-examples" aria-label="Example Ask Zayn prompts">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => onChange(example)}
          >
            {example}
          </button>
        ))}
      </div>
    </form>
  );
}
