"use client";

import Link from "next/link";
import {
  ArrowRight,
  FileText,
  MessageCircle,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";

function PdfTurnsIntoChatAnimation() {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#101012] p-6 shadow-2xl">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.08),transparent_36%)]" />

      <div className="relative mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium text-zinc-200">
          <FileText size={16} />
          Chat with a PDF
        </div>
        <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-xs text-emerald-300">
          PDF-only answers
        </span>
      </div>

      <div className="relative min-h-[430px]">
        <div className="pdf-card absolute left-1/2 top-4 w-[230px] -translate-x-1/2 rounded-2xl border border-white/10 bg-[#17171a] p-4 shadow-2xl">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-black">
              <FileText size={20} />
            </div>
            <div>
              <p className="text-sm font-medium text-white">policy.pdf</p>
              <p className="text-xs text-zinc-500">12 pages</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="h-2 w-full rounded-full bg-white/20" />
            <div className="h-2 w-5/6 rounded-full bg-white/10" />
            <div className="h-2 w-4/5 rounded-full bg-white/10" />

            <div className="my-4 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3">
              <div className="h-2 w-full rounded-full bg-emerald-300/50" />
              <div className="mt-2 h-2 w-2/3 rounded-full bg-emerald-300/30" />
            </div>

            <div className="h-2 w-full rounded-full bg-white/10" />
            <div className="h-2 w-3/4 rounded-full bg-white/10" />
            <div className="h-2 w-5/6 rounded-full bg-white/10" />
          </div>

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-zinc-400">
            <UploadCloud size={14} />
            Uploaded successfully
          </div>
        </div>

        <div className="question-bubble absolute right-0 top-[160px] max-w-[260px] rounded-2xl bg-white px-4 py-3 text-sm leading-6 text-black shadow-xl">
          What is the cancellation policy?
        </div>

        <div className="answer-bubble absolute left-0 top-[245px] max-w-[300px] rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm leading-6 text-zinc-200 shadow-xl">
          You can cancel with 30 days written notice.
          <div className="mt-3 inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-zinc-400">
            <FileText size={12} />
            Found on page 4
          </div>
        </div>

        <div className="missing-bubble absolute bottom-4 right-0 max-w-[260px] rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-sm leading-6 text-zinc-200 shadow-xl">
          Refund amount?
          <div className="mt-3 rounded-xl bg-black/30 px-3 py-2 text-zinc-400">
            Not found in pdf
          </div>
        </div>
      </div>

      <style jsx>{`
        .pdf-card {
          animation: pdf-drift 6s ease-in-out infinite;
        }

        .question-bubble {
          animation: bubble-in 6s ease-in-out infinite;
        }

        .answer-bubble {
          animation: answer-in 6s ease-in-out infinite;
        }

        .missing-bubble {
          animation: missing-in 6s ease-in-out infinite;
        }

        @keyframes pdf-drift {
          0%,
          100% {
            transform: translateX(-50%) translateY(0) rotate(0deg);
          }
          35% {
            transform: translateX(-50%) translateY(-8px) rotate(-1deg);
          }
          70% {
            transform: translateX(-50%) translateY(4px) rotate(1deg);
          }
        }

        @keyframes bubble-in {
          0%,
          18% {
            opacity: 0;
            transform: translateY(12px) scale(0.96);
          }
          28%,
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes answer-in {
          0%,
          38% {
            opacity: 0;
            transform: translateY(12px) scale(0.96);
          }
          50%,
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes missing-in {
          0%,
          58% {
            opacity: 0;
            transform: translateY(12px) scale(0.96);
          }
          70%,
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </div>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#09090b]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-black">
              <FileText size={16} />
            </span>
            DocMind
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-white/5 hover:text-white"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-black hover:bg-zinc-200"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-[0.9fr_1fr] md:py-24">
        <div>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            AI answers from your PDF only
          </div>

          <h1 className="max-w-3xl text-5xl font-semibold tracking-[-0.045em] text-white md:text-7xl">
            Turn any PDF into a conversation.
          </h1>

          <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-400">
            Upload a document, ask questions in normal language, and get clear answers from the PDF.
            If the answer is not inside the document, DocMind says Not found in pdf.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-medium text-black hover:bg-zinc-200"
            >
              Start chatting
              <ArrowRight size={16} />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] px-5 py-3 text-sm font-medium text-white hover:bg-white/[0.06]"
            >
              Sign in
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap gap-3 text-xs text-zinc-500">
            <span className="rounded-full border border-white/10 px-3 py-1">Upload PDF</span>
            <span className="rounded-full border border-white/10 px-3 py-1">Ask questions</span>
            <span className="rounded-full border border-white/10 px-3 py-1">Get sourced answers</span>
          </div>
        </div>

        <PdfTurnsIntoChatAnimation />
      </section>

      <section className="border-t border-white/10">
        <div className="mx-auto grid max-w-6xl gap-4 px-5 py-10 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <UploadCloud size={20} className="mb-4 text-zinc-200" />
            <h3 className="font-medium text-white">Upload your PDF</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              Add reports, contracts, manuals, notes, or research papers.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <MessageCircle size={20} className="mb-4 text-zinc-200" />
            <h3 className="font-medium text-white">Ask naturally</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              Ask questions like you would ask a person. No technical prompts needed.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <ShieldCheck size={20} className="mb-4 text-zinc-200" />
            <h3 className="font-medium text-white">Stay grounded</h3>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              Answers come from your PDF. Missing information returns Not found in pdf.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}