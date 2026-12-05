import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";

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
        <div className="doc-auth-card">{children}</div>
      </div>
    </main>
  );
}
