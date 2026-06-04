import type { FormEvent, RefObject } from "react";

interface CompanionCommandInputProps {
  value: string;
  disabled?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function CompanionCommandInput({
  value,
  disabled = false,
  inputRef,
  onChange,
  onSubmit,
}: CompanionCommandInputProps) {
  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form className="companion-command" onSubmit={handleSubmit}>
      <label className="companion-command-label" htmlFor="companion-command-input">
        Ask Zayn from here
      </label>
      <div className="companion-command-row">
        <input
          ref={inputRef}
          id="companion-command-input"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Explain this passage, summarize this project, trace this term..."
        />
        <button type="submit" disabled={disabled || !value.trim()}>
          Ask
        </button>
      </div>
      <div className="companion-command-examples" aria-label="Example companion prompts">
        <span>Read this aloud</span>
        <span>Save this to Obsidian</span>
        <span>Trace term fiqh</span>
      </div>
    </form>
  );
}
