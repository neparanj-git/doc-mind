"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { PasswordField } from "../password-field";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function friendlyAuthError(message: string) {
    const normalized = message.toLowerCase();

    if (
      normalized.includes("load failed") ||
      normalized.includes("failed to fetch") ||
      normalized.includes("network")
    ) {
      return "The authentication service is starting up or temporarily unavailable. Please wait a few seconds and try again.";
    }

    if (normalized.includes("already registered") || normalized.includes("already exists")) {
      return "An account with this email already exists. Try signing in instead.";
    }

    if (normalized.includes("password")) {
      return message;
    }

    if (normalized.includes("invalid") && normalized.includes("email")) {
      return "Please enter a valid email address.";
    }

    return message;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    setError("");

    if (!fullName || !email || !password) {
      setError("Please fill all fields.");
      toast.error("Please fill all fields.");
      return;
    }
  
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      toast.error("Password must be at least 6 characters.");
      return;
    }
  
    try {
      setLoading(true);
  
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });
  
      if (error) {
        const message = friendlyAuthError(error.message);
        setError(message);
        toast.error(message);
        return;
      }
  
      if (!data.session) {
        // Email confirmation is turned on for this project, so there's no
        // session yet. Redirecting to /chat would just bounce back to
        // /login, so tell the person to confirm their email instead.
        toast.success("Account created! Check your email to confirm before signing in.");
        router.replace("/login");
        return;
      }

      toast.success("Account created successfully!");

      router.replace("/chat");
    } catch (err) {
      console.error(err);
      const message = "Something went wrong. Please try again.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <header className="doc-auth-heading">
        <h1 id="account-title">Create your account</h1>
        <p>Create a workspace for your PDFs.</p>
      </header>

      <form onSubmit={handleSubmit} className="doc-auth-form" aria-busy={loading}>
        {error && <p className="doc-auth-error" role="alert">{error}</p>}
        <div className="doc-auth-field">
          <label htmlFor="signup-name">Full name</label>
          <input
            id="signup-name"
            className="doc-auth-input"
            name="name"
            autoComplete="name"
            required
            value={fullName}
            onChange={(event) => {
              setFullName(event.target.value);
              setError("");
            }}
          />
        </div>
        <div className="doc-auth-field">
          <label htmlFor="signup-email">Email</label>
          <input
            id="signup-email"
            className="doc-auth-input"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError("");
            }}
          />
        </div>

        <PasswordField
          autoComplete="new-password"
          hint="Use at least 6 characters."
          value={password}
          onChange={(value) => {
            setPassword(value);
            setError("");
          }}
        />

        <button type="submit" disabled={loading} className="doc-auth-submit">
          {loading && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}
          Create account
        </button>
      </form>

      <p className="doc-auth-footer">Already have an account? <Link href="/login" prefetch={false}>Sign in</Link></p>
    </>
  );
}
