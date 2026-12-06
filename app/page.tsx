import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { DocumentPreview } from "./document-preview";
import { HeroSurface } from "./hero-surface";
import { LandingIntro } from "./landing-intro";
import { ProcessOverview } from "./process-overview";

export const metadata: Metadata = {
  title: "DocMind — Ask your PDFs",
  description: "Upload a PDF, see how DocMind extracts the text, and get answers with source passages.",
};

export default function Home() {
  return (
    <main className="doc-home">
      <LandingIntro />
      <header className="doc-nav">
        <Link href="/" className="doc-brand" aria-label="DocMind home">
          <FileText aria-hidden="true" />
          DocMind
        </Link>
        <nav aria-label="Main navigation">
          <a className="doc-nav-overview" href="#how-it-works">How it works</a>
          <Link className="doc-login" href="/login" prefetch={false}>Log in</Link>
          <Link className="doc-primary doc-nav-primary" href="/chat" prefetch={false}>Open workspace</Link>
        </nav>
      </header>

      <HeroSurface>
        <div className="doc-hero-copy">
          <h1 id="hero-title">Ask your PDFs. <span>Find the passage.</span></h1>
          <p>Upload a PDF, ask a question, and see the passages behind the answer.</p>
          <div className="doc-hero-actions">
            <Link className="doc-primary" href="/chat" prefetch={false}>
              Open workspace <ArrowRight aria-hidden="true" size={18} />
            </Link>
            <a className="doc-hero-secondary" href="#how-it-works">How it works</a>
          </div>
        </div>
        <DocumentPreview />
      </HeroSurface>

      <ProcessOverview />
    </main>
  );
}
