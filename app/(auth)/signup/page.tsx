"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, FileText, Loader2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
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
    <main className="min-h-screen bg-[#09090b] text-white">
      <header className="border-b border-white/10 bg-[#09090b]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-black">
              <FileText size={16} />
            </span>
            DocMind
          </Link>
          <Link href="/login" className="text-sm text-zinc-400 hover:text-white">
            Sign in
          </Link>
        </div>
      </header>

      <section className="flex min-h-[calc(100vh-64px)] items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-semibold tracking-[-0.035em]">Create your account</h1>
            <p className="mt-2 text-sm text-zinc-400">Start chatting with your PDFs.</p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#111113] p-6 shadow-2xl">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                  {error}
                </div>
              )}

              <input required value={fullName} onChange={(e) => { setFullName(e.target.value); setError(""); }} placeholder="Full name" className="h-10 w-full rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-white/30" />
              <input required type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} placeholder="Email address" className="h-10 w-full rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-white/30" />

              <div className="relative">
                <input required type={showPass ? "text" : "password"} value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} placeholder="Password" className="h-10 w-full rounded-lg border border-white/10 bg-black/30 px-3 pr-10 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-white/30" />
                <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white">
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <button disabled={loading} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-white text-sm font-medium text-black hover:bg-zinc-200 disabled:opacity-60">
                {loading && <Loader2 size={16} className="animate-spin" />}
                Create account
              </button>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
