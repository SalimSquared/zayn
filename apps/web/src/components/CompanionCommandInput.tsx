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
        Ask Zayn
      </label>
      <div className="companion-command-row">
        <input
          ref={inputRef}
          id="companion-command-input"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Type a command or question..."
        />
        <button type="submit" disabled={disabled || !value.trim()}>
          Ask
        </button>
      </div>
    </form>
  );
}
