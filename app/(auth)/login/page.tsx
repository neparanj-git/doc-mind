"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, FileText, Loader2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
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
    <main className="min-h-screen bg-[#09090b] text-white">
      <header className="border-b border-white/10 bg-[#09090b]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-black">
              <FileText size={16} />
            </span>
            DocMind
          </Link>
          <Link href="/signup" className="text-sm text-zinc-400 hover:text-white">
            Create account
          </Link>
        </div>
      </header>

      <section className="flex min-h-[calc(100vh-64px)] items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-semibold tracking-[-0.035em]">Welcome back</h1>
            <p className="mt-2 text-sm text-zinc-400">Sign in to continue with your PDFs.</p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#111113] p-6 shadow-2xl">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                  {error}
                </div>
              )}

              <label className="block">
                <span className="mb-1.5 block text-sm text-zinc-300">Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  placeholder="you@example.com"
                  className="h-10 w-full rounded-lg border border-white/10 bg-black/30 px-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-white/30"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm text-zinc-300">Password</span>
                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    placeholder="Enter your password"
                    className="h-10 w-full rounded-lg border border-white/10 bg-black/30 px-3 pr-10 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-white/30"
                  />
                  <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:bg-white/10 hover:text-white">
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <button disabled={loading} className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-white text-sm font-medium text-black hover:bg-zinc-200 disabled:opacity-60">
                {loading && <Loader2 size={16} className="animate-spin" />}
                Sign in
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-zinc-500">
            New here? <Link href="/signup" className="text-white hover:underline">Create an account</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
