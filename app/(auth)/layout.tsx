import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { DocumentPreview } from "../document-preview";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="doc-auth">
      <header className="doc-nav">
        <Link href="/" className="doc-brand" aria-label="DocMind home">
          <FileText aria-hidden="true" />
          DocMind
        </Link>
        <nav aria-label="Main navigation">
          <Link href="/" className="doc-nav-action doc-auth-home">
            <ArrowLeft size={16} aria-hidden="true" /> Back to home
          </Link>
        </nav>
      </header>

      <div className="doc-auth-stage">
        <div className="doc-auth-card">
          <div className="doc-auth-overview">
            <div>
              <p className="doc-auth-overview-title">Your document workspace</p>
              <p>Upload a PDF, ask a question, and find the passage behind the answer.</p>
            </div>
            <DocumentPreview />
          </div>
          <section className="doc-auth-content" aria-labelledby="account-title">
            {children}
          </section>
        </div>
      </div>
    </main>
  );
}
