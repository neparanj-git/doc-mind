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
  Menu,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  UploadCloud,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { answerWithSources, NOT_FOUND } from "@/lib/grounding";
import { supabase } from "@/lib/supabase";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

type PDF = {
  id: string;
  name: string;
  size: number;
  pages?: number;
  uploadedAt?: string;
};

type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
};

export default function ChatPage() {
  const router = useRouter();

  const [messages, setMessages] = useState<Message[]>([]);
  const [pdfs, setPdfs] = useState<PDF[]>([]);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState<boolean | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);

  const busy = loading || uploading || loadingConversation;
  const selectedPdfs = pdfs.filter((pdf) => !excludedIds.includes(pdf.id));

  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, [messages, loading]);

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
    setActiveConversationId(null);
    setMessages([]);
    setPdfs([]);
    setExcludedIds([]);
    setInput("");
    setError("");
    if (window.matchMedia("(max-width: 720px)").matches) setSidebarOpen(false);
  }

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []).filter(
      (file) => file.type === "application/pdf"
    );

    if (!files.length) return;

    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    if (activeConversationId) {
      formData.append("conversationId", activeConversationId);
    }

    setUploading(true);
    setError("");

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Upload failed.");
      }

      const uploaded = (data.uploaded || []).map(
        (item: { document: PDF }) => item.document
      );

      setPdfs((current) => [...current, ...uploaded]);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setUploading(false);

      if (fileRef.current) {
        fileRef.current.value = "";
      }
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();

    const question = input.trim();
    if (!question || busy || !selectedPdfs.length) return;
    const questionId = crypto.randomUUID();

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
    setUserMenuOpen(false);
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
        <button
          type="button"
          onClick={() => setSidebarOpen((value) =>
            !(value ?? !window.matchMedia("(max-width: 720px)").matches)
          )}
          aria-label="Toggle chat history"
          aria-controls="chat-sidebar"
          aria-expanded={sidebarOpen ?? undefined}
          className="workspace-history-toggle"
        >
          <Menu size={18} aria-hidden="true" />
          <span>History</span>
        </button>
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

            {conversations.length === 0 && (
              <p className="px-2 text-sm text-slate-600">
                Your chats will show up here.
              </p>
            )}

            {conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`group mt-1 flex w-full items-center gap-1 rounded-lg transition-colors ${
                  conversation.id === activeConversationId
                    ? "bg-[#e2e8f6] text-[#36457c]"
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
            {userMenuOpen && (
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
              onClick={() => setUserMenuOpen((value) => !value)}
              aria-expanded={userMenuOpen}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2 hover:bg-white/80"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e7ebf6] text-[#36457c]">
                  <User size={16} />
                </div>

                <div className="min-w-0 text-left">
                  <p className="truncate text-sm font-semibold">{userName || "Account"}</p>
                  <p className="truncate text-xs text-slate-600">{userEmail}</p>
                </div>
              </div>

              <ChevronUp
                size={16}
                className={`shrink-0 text-slate-600 transition-transform ${
                  userMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
        </aside>

        <section aria-label="PDF conversation" className="workspace-conversation">
          <div className="workspace-thread">
            <div className="workspace-thread-content">
              {loadingConversation ? (
                <div className="flex justify-start">
                  <div className="workspace-status flex items-center gap-2">
                    <Loader2 size={16} className="animate-spin" />
                    Loading chat
                  </div>
                </div>
              ) : (
                <>
                  {!messages.length && (
                    <div className="workspace-empty">
                      <span className="workspace-document-icon">
                        <FileText size={29} strokeWidth={1.6} aria-hidden="true" />
                      </span>
                      <h2>{pdfs.length ? "What would you like to know?" : "Open a document"}</h2>
                      <p>{pdfs.length
                        ? "Ask a question about the selected PDFs below."
                        : "Upload a PDF to ask questions and see the passages behind the answers."}</p>
                      {!pdfs.length && (
                        <button type="button" className="workspace-primary" disabled={busy} onClick={() => fileRef.current?.click()}>
                          {uploading ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <UploadCloud size={17} aria-hidden="true" />}
                          {uploading ? "Uploading…" : "Upload a PDF"}
                        </button>
                      )}
                    </div>
                  )}
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${
                        message.role === "user" ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[92%] min-w-0 break-words rounded-2xl px-4 py-3 text-sm leading-6 md:max-w-[85%] ${
                          message.role === "user"
                            ? "bg-[#e1e8f8] text-[#27345a]"
                            : "border border-[var(--landing-border)] bg-white text-slate-800"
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
                            {message.content}
                          </ReactMarkdown>
                        ) : (
                          message.content
                        )}
                      </div>
                    </div>
                  ))}

                  {loading && (
                    <div className="flex justify-start">
                      <div className="workspace-status flex items-center gap-2">
                        <Loader2 size={16} className="animate-spin" />
                        Checking document passages…
                      </div>
                    </div>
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
                  <legend className="mb-1 text-xs font-medium text-slate-600">Search these PDFs</legend>
                  <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">
                    {pdfs.map((pdf) => (
                      <label key={pdf.id} className="flex min-w-0 items-center gap-2 rounded-lg border border-[var(--landing-border)] bg-white/80 px-2 py-1 text-xs text-slate-800">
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
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[#36457c] hover:bg-slate-100 disabled:opacity-50"
                  >
                    {uploading ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <UploadCloud size={16} />
                    )}
                    {uploading ? "Uploading" : "Upload PDF"}
                  </button>

                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf"
                    multiple
                    hidden
                    onChange={upload}
                  />

                  <button
                    type="submit"
                    disabled={!input.trim() || !selectedPdfs.length || busy}
                    aria-label="Send question"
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
