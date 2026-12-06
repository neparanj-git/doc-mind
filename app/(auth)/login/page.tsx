"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { PasswordField } from "../password-field";

export default function LoginPage() {
  const router = useRouter();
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

    if (normalized.includes("invalid login credentials")) {
      return "Incorrect email or password. Please try again.";
    }

    if (normalized.includes("email not confirmed")) {
      return "Please confirm your email before signing in.";
    }

    return message;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    setError("");

    if (!email || !password) {
      setError("Please enter email and password.");
      toast.error("Please enter email and password.");
      return;
    }
  
    try {
      setLoading(true);
  
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
  
      if (error) {
        const message = friendlyAuthError(error.message);
        setError(message);
        toast.error(message);
        return;
      }
  
      if (!data.session) {
        setError("No session created. Please try again.");
        toast.error("No session created.");
        return;
      }
  
      toast.success("Login successful!");
  
      // Wait for session to be stored
      await new Promise((resolve) => setTimeout(resolve, 800));
  
      // Refresh router cache
      router.refresh();
  
      // Navigate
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
        <h1 id="account-title">Welcome back</h1>
        <p>Sign in to return to your workspace.</p>
      </header>

      <form onSubmit={handleSubmit} className="doc-auth-form" aria-busy={loading}>
        {error && <p className="doc-auth-error" role="alert">{error}</p>}
        <div className="doc-auth-field">
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            className="doc-auth-input"
            type="email"
            name="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError("");
            }}
          />
        </div>

        <PasswordField
          autoComplete="current-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setError("");
          }}
        />

        <button type="submit" disabled={loading} className="doc-auth-submit">
          {loading && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}
          Sign in
        </button>
      </form>

      <p className="doc-auth-footer">New here? <Link href="/signup" prefetch={false}>Create an account</Link></p>
    </>
  );
}
