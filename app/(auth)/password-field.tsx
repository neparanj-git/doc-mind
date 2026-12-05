"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

type PasswordFieldProps = {
  autoComplete: "current-password" | "new-password";
  hint?: string;
  onChange: (value: string) => void;
  value: string;
};

export function PasswordField({ autoComplete, hint, onChange, value }: PasswordFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <div className="doc-auth-field">
      <label htmlFor={id}>Password</label>
      <div className="doc-auth-password">
        <input
          id={id}
          className="doc-auth-input"
          type={visible ? "text" : "password"}
          name="password"
          autoComplete={autoComplete}
          aria-describedby={hint ? `${id}-hint` : undefined}
          required
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          className="doc-auth-reveal"
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="doc-auth-hint">{hint}</p>}
    </div>
  );
}
