"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ChevronUp,
  FileText,
  Loader2,
  LogOut,
  History,
  ChevronDown,
  BookOpenText,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Paperclip,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { answerWithSources, NOT_FOUND } from "@/lib/grounding";
import { supabase } from "@/lib/supabase";
import { DocumentUpload } from "./document-upload";
import type { WorkspaceDocument } from "./upload-pdfs";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
};

export default function ChatPage() {
  const router = useRouter();

  const [messages, setMessages] = useState<Message[]>([]);
  const [pdfs, setPdfs] = useState<WorkspaceDocument[]>([]);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState<boolean | null>(null);
  const [accountMenu, setAccountMenu] = useState<"header" | "sidebar" | null>(null);

  const [loadingHistory, setLoadingHistory] = useState(true);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);

  const busy = loading || uploading || loadingConversation;
  const showUpload = !pdfs.length || uploadOpen;
  const selectedPdfs = pdfs.filter((pdf) => !excludedIds.includes(pdf.id));

  const questionRef = useRef<HTMLTextAreaElement>(null);
  const uploadToggle = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, [messages, loading, uploadOpen]);

  useEffect(() => {
    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      const fullName =
        (user.user_metadata?.full_name as string | undefined) ||
        user.email?.split("@")[0] ||
        "Account";

      setUserName(fullName);
      setUserEmail(user.email || "");
    }

    loadUser();
  }, [router]);

  async function loadConversations() {
    try {
      const response = await fetch("/api/conversations");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Could not load chat history.");
      }

      setConversations(data.conversations || []);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    loadConversations();
  }, []);

  async function openConversation(conversationId: string) {
    if (busy || conversationId === activeConversationId) return;

    setLoadingConversation(true);
    setError("");

    try {
      const response = await fetch(`/api/conversations/${conversationId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Could not load this chat.");
      }

      setUploadOpen(false);
      setActiveConversationId(conversationId);
      setMessages(data.messages ?? []);
      setPdfs(data.documents ?? []);
      setExcludedIds([]);
      setInput("");
      if (window.matchMedia("(max-width: 720px)").matches) setSidebarOpen(false);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setLoadingConversation(false);
    }
  }

  async function deleteChat(
    e: React.MouseEvent<HTMLButtonElement>,
    conversationId: string
  ) {
    e.stopPropagation();
  
    const confirmed = window.confirm("Delete this chat?");
    if (!confirmed) return;
  
    setError("");
  
    try {
      const response = await fetch(`/api/conversations/${conversationId}`, {
        method: "DELETE",
      });
  
      const data = await response.json();
  
      if (!response.ok) {
        throw new Error(data?.error || "Could not delete this chat.");
      }
  
      setConversations((conversations) =>
        conversations.filter((conversation) => conversation.id !== conversationId)
      );
  
      if (conversationId === activeConversationId) {
        setUploadOpen(false);
        setActiveConversationId(null);
        setMessages([]);
        setPdfs([]);
        setExcludedIds([]);
        setInput("");
      }
    } catch (error) {
      setError((error as Error).message);
    }
  }

  function startNewChat() {
    setUploadOpen(false);
    setActiveConversationId(null);
    setMessages([]);
    setPdfs([]);
    setExcludedIds([]);
    setInput("");
    setError("");
    if (window.matchMedia("(max-width: 720px)").matches) setSidebarOpen(false);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();

    const question = input.trim();
    if (!question || busy || !selectedPdfs.length) return;
    const questionId = crypto.randomUUID();
    setUploadOpen(false);

    setMessages((messages) => [
      ...messages,
      {
        id: questionId,
        role: "user",
        content: question,
      },
    ]);

    setInput("");
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question,
          documentIds: selectedPdfs.map((pdf) => pdf.id),
          attachmentIds: pdfs.map((pdf) => pdf.id),
          conversationId: activeConversationId,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Chat failed.");
      }

      setMessages((messages) => [
        ...messages,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: answerWithSources(data.answer, data.evidence ?? []),
        },
      ]);

      if (data.conversationId) {
        setActiveConversationId(data.conversationId);
        void loadConversations();
      }
    } catch (error) {
      setError((error as Error).message);
      setMessages((current) => current.filter(({ id }) => id !== questionId));
      setInput(question);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    setAccountMenu(null);
    await supabase.auth.signOut();
    router.replace("/");
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <Link href="/" className="doc-brand" aria-label="DocMind home">
          <FileText aria-hidden="true" />
          DocMind
        </Link>
        <h1>Document workspace</h1>
        <div className="workspace-header-actions">
          <button
            type="button"
            onClick={() => setSidebarOpen((value) =>
              !(value ?? !window.matchMedia("(max-width: 720px)").matches)
            )}
            aria-label="Toggle chat history"
            title="Toggle chat history"
            aria-controls="chat-sidebar"
            aria-expanded={sidebarOpen ?? undefined}
            className="workspace-history-toggle"
          >
            <History size={18} aria-hidden="true" />
            <span>History</span>
          </button>
          <div className="workspace-header-account" onKeyDown={(event) => {
            if (event.key === "Escape") setAccountMenu(null);
          }}>
            <button
              type="button"
              className="workspace-avatar"
              aria-label="Account options"
              title="Account options"
              aria-expanded={accountMenu === "header"}
              onClick={() => setAccountMenu((menu) => menu === "header" ? null : "header")}
            >
              <UserRound size={18} aria-hidden="true" />
            </button>
            {accountMenu === "header" && (
              <div className="workspace-account-popover">
                <p className="truncate px-3 pt-2 text-sm font-semibold">{userName || "Account"}</p>
                <p className="truncate px-3 pb-2 text-xs text-slate-600">{userEmail}</p>
                <button type="button" onClick={handleLogout}>
                  <LogOut size={16} aria-hidden="true" /> Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="workspace-body">
        {sidebarOpen === true && (
          <button
            type="button"
            className="workspace-scrim"
            aria-label="Close chat history"
            tabIndex={-1}
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <aside
          id="chat-sidebar"
          aria-label="Chat history"
          className="workspace-sidebar"
          data-open={sidebarOpen ?? "auto"}
        >
          <div className="p-4">
            <button
              type="button"
              onClick={startNewChat}
              disabled={busy}
              className="workspace-new-chat"
            >
              <Plus size={18} aria-hidden="true" />
              New chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <p className="mb-3 px-2 text-sm font-semibold text-slate-700">
              Recent chats
            </p>

            {loadingHistory ? (
              <div className="workspace-history-loading" role="status" aria-label="Loading recent chats">
                <span /><span /><span />
              </div>
            ) : conversations.length === 0 && (
              <p className="px-2 text-sm text-slate-600">
                Your chats appear here after you ask your first question.
              </p>
            )}

            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`group mt-1 flex w-full items-center gap-1 rounded-lg transition-colors ${
                  conversation.id === activeConversationId
                    ? "bg-[var(--doc-soft-blue)] text-[var(--landing-indigo)]"
                    : "text-slate-700 hover:bg-white/80"
                }`}
              >
                <button
                  type="button"
                  onClick={() => openConversation(conversation.id)}
                  disabled={busy}
                  aria-current={conversation.id === activeConversationId ? "true" : undefined}
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left text-sm"
                >
                  <MessageSquare size={15} className="shrink-0" />
                  <span className="truncate">{conversation.title}</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => deleteChat(e, conversation.id)}
                  disabled={busy}
                  className="mr-1 rounded-md p-2 text-slate-600 hover:bg-red-100 hover:text-red-800"
                  aria-label={`Delete ${conversation.title}`}
                  title="Delete chat"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="relative shrink-0 border-t border-[var(--landing-border)] p-3">
            {accountMenu === "sidebar" && (
              <div className="absolute bottom-full left-3 right-3 z-10 rounded-lg border border-[var(--landing-border)] bg-white p-1 shadow-lg">
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2 px-3 py-3 text-sm rounded-md text-slate-700 hover:bg-slate-100"
                >
                  <LogOut size={16} />
                  Log out
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setAccountMenu((menu) => menu === "sidebar" ? null : "sidebar")}
              aria-expanded={accountMenu === "sidebar"}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2 hover:bg-white/80"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--doc-soft-blue)] text-[var(--landing-indigo)]">
                  <UserRound size={16} />
                </div>

                <div className="min-w-0 text-left">
                  <p className="truncate text-sm font-semibold">{userName || "Account"}</p>
                  <p className="truncate text-xs text-slate-600">{userEmail}</p>
                </div>
              </div>

              <ChevronUp
                size={16}
                className={`shrink-0 text-slate-600 transition-transform ${
                  accountMenu === "sidebar" ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
        </aside>

        <section aria-label="PDF conversation" className="workspace-conversation">
          <div className="workspace-thread">
            <div className="workspace-thread-content">
              {loadingConversation ? (
                <div className="workspace-chat-loading" role="status" aria-label="Loading chat">
                  <span /><span /><span />
                </div>
              ) : (
                <>
                  {!messages.length && !showUpload && (
                    <div className="workspace-empty">
                      <BookOpenText size={26} aria-hidden="true" />
                      <h2>Ask about your documents</h2>
                      <p>Choose which PDFs to search, then ask a question below.</p>
                    </div>
                  )}
                  {messages.map((message) => {
                    const sourceStart = message.role === "assistant" ? message.content.lastIndexOf("\n\n### Source passages\n\n> **") : -1;
                    const answer = sourceStart === -1 ? message.content : message.content.slice(0, sourceStart);
                    const sources = sourceStart === -1 ? "" : message.content.slice(sourceStart + "\n\n### Source passages\n\n".length);
                    return (
                      <div
                        key={message.id}
                        className={`workspace-message flex ${
                          message.role === "user" ? "justify-end" : "justify-start"
                        }`}
                      >
                        {message.role === "assistant" && <span className="workspace-answer-mark" aria-hidden="true"><FileText size={16} /></span>}
                        <div
                          className={`workspace-bubble ${
                            message.role === "user"
                              ? "workspace-question"
                              : "workspace-answer"
                          }`}
                        >
                          {message.role === "assistant" && message.content === NOT_FOUND ? (
                            <span className="font-semibold tracking-wide text-[#36457c]">{NOT_FOUND}</span>
                          ) : message.role === "assistant" ? (
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              disallowedElements={["img"]}
                              components={{
                                h1: ({ children }) => (
                                  <h1 className="mb-3 text-lg font-semibold leading-7 text-slate-800">
                                    {children}
                                  </h1>
                                ),
                                h2: ({ children }) => (
                                  <h2 className="mb-2 mt-4 text-base font-semibold leading-6 text-slate-800 first:mt-0">
                                    {children}
                                  </h2>
                                ),
                                h3: ({ children }) => (
                                  <h3 className="mb-2 mt-3 text-sm font-semibold leading-6 text-slate-800 first:mt-0">
                                    {children}
                                  </h3>
                                ),
                                blockquote: ({ children }) => (
                                  <blockquote className="my-2 rounded-r-lg border-l-2 border-[#93a4cd] bg-[#eef2fb] px-3 py-2 text-[#34416a]">
                                    {children}
                                  </blockquote>
                                ),
                                p: ({ children }) => (
                                  <p className="mb-3 last:mb-0">{children}</p>
                                ),
                                ul: ({ children }) => (
                                  <ul className="mb-3 ml-5 list-disc space-y-1.5 last:mb-0">
                                    {children}
                                  </ul>
                                ),
                                ol: ({ children }) => (
                                  <ol className="mb-3 ml-5 list-decimal space-y-1.5 last:mb-0">
                                    {children}
                                  </ol>
                                ),
                                li: ({ children }) => (
                                  <li className="pl-1 leading-6">{children}</li>
                                ),
                                strong: ({ children }) => (
                                  <strong className="font-semibold text-slate-800">{children}</strong>
                                ),
                                // Fenced code blocks come through with a
                                // `language-xxx` className; inline code does not.
                                code: ({ className, children }) => {
                                  const match = /language-(\w+)/.exec(className || "");
                                  const codeString = String(children).replace(/\n$/, "");

                                  if (match) {
                                    return (
                                      <code className="block overflow-x-auto whitespace-pre text-xs text-slate-800">
                                        {codeString}
                                      </code>
                                    );
                                  }

                                  return (
                                    <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[0.9em] text-slate-800">
                                      {children}
                                    </code>
                                  );
                                },
                                pre: ({ children }) => (
                                  <pre className="mb-3 overflow-x-auto rounded-lg border border-[var(--landing-border)] bg-slate-50 p-3 last:mb-0">
                                    {children}
                                  </pre>
                                ),
                                table: ({ children }) => (
                                  <div className="mb-3 overflow-x-auto rounded-lg border border-[var(--landing-border)] last:mb-0">
                                    <table className="w-full border-collapse text-left text-sm">
                                      {children}
                                    </table>
                                  </div>
                                ),
                                thead: ({ children }) => (
                                  <thead className="bg-slate-100">{children}</thead>
                                ),
                                tbody: ({ children }) => <tbody>{children}</tbody>,
                                tr: ({ children }) => (
                                  <tr className="border-b border-[var(--landing-border)] last:border-b-0">
                                    {children}
                                  </tr>
                                ),
                                th: ({ children }) => (
                                  <th className="border-r border-[var(--landing-border)] px-3 py-2 font-semibold text-slate-800 last:border-r-0">
                                    {children}
                                  </th>
                                ),
                                td: ({ children }) => (
                                  <td className="border-r border-[var(--landing-border)] px-3 py-2 align-top text-slate-800 last:border-r-0">
                                    {children}
                                  </td>
                                ),
                              }}
                            >
                              {answer}
                            </ReactMarkdown>
                          ) : (
                            message.content
                          )}
                          {sources && (
                            <details className="workspace-citations">
                              <summary>
                                <BookOpenText size={16} aria-hidden="true" />
                                Source passages
                                <ChevronDown size={16} aria-hidden="true" />
                              </summary>
                              <div className="workspace-citation-list">
                                <ReactMarkdown disallowedElements={["img"]}>{sources}</ReactMarkdown>
                              </div>
                            </details>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {loading && (
                    <div className="flex justify-start">
                      <div className="workspace-status flex items-center gap-2">
                        <Loader2 size={16} className="animate-spin" />
                        Checking document passages…
                      </div>
                    </div>
                  )}

                  {showUpload && (
                    <DocumentUpload
                      conversationId={activeConversationId}
                      disabled={loading || loadingConversation}
                      onBusy={(value) => {
                        setUploading(value);
                        if (value) setError("");
                      }}
                      onUploaded={(documents) => {
                        setPdfs((current) => [...current, ...documents]);
                        setUploadOpen(true);
                      }}
                      onAsk={() => {
                        setUploadOpen(false);
                        questionRef.current?.focus();
                      }}
                      onClose={pdfs.length ? () => {
                        setUploadOpen(false);
                        uploadToggle.current?.focus();
                      } : undefined}
                    />
                  )}
                  <div ref={endRef} />
                </>
              )}
            </div>
          </div>

          <div className="workspace-composer-area">
            <div className="workspace-composer-content">
              {error && (
                <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </div>
              )}

              {pdfs.length > 0 && (
                <fieldset className="mb-3">
                  <legend className="mb-2 text-sm font-semibold text-slate-700">Search these PDFs</legend>
                  <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">
                    {pdfs.map((pdf) => (
                      <label key={pdf.id} className="workspace-source">
                        <input
                          type="checkbox"
                          className="accent-[#36457c]"
                          disabled={busy}
                          checked={!excludedIds.includes(pdf.id)}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setExcludedIds((current) => checked
                              ? current.filter((id) => id !== pdf.id)
                              : [...current, pdf.id]);
                          }}
                        />
                        <span className="truncate" title={pdf.name}>{pdf.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              <form
                onSubmit={send}
                className="workspace-composer"
              >
                <textarea
                  ref={questionRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  rows={2}
                  maxLength={4000}
                  readOnly={busy}
                  disabled={!selectedPdfs.length}
                  aria-label="Question for your PDFs"
                  placeholder={selectedPdfs.length ? "Ask a question about your PDFs…" : "Select or upload a PDF to ask a question"}
                  className="w-full resize-none bg-transparent px-2 py-2 text-base text-slate-800 outline-none placeholder:text-slate-600"
                />

                <div className="flex items-center justify-between">
                  {pdfs.length > 0 ? (
                    <button
                      ref={uploadToggle}
                      type="button"
                      onClick={() => setUploadOpen((open) => !open)}
                      aria-expanded={showUpload}
                      aria-controls={showUpload ? "pdf-upload" : undefined}
                      disabled={busy}
                      className="workspace-attach"
                    >
                      <Paperclip size={17} aria-hidden="true" />
                      {uploadOpen ? "Hide upload" : "Add PDFs"}
                    </button>
                  ) : <span />}

                  <button
                    type="submit"
                    disabled={!input.trim() || !selectedPdfs.length || busy}
                    aria-label="Send question"
                      title="Send question"
                    className="workspace-primary workspace-send"
                  >
                    <Send size={16} />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
