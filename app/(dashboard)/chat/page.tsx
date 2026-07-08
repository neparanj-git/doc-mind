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
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

const GREETING: Message = {
  id: "greeting",
  role: "assistant",
  content:
    "Upload a PDF and ask me anything. I will answer only from the PDF. If it is missing, I will say: Not found in pdf.",
};

export default function ChatPage() {
  const router = useRouter();

  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [pdfs, setPdfs] = useState<PDF[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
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
    if (conversationId === activeConversationId) return;

    setLoadingConversation(true);
    setError("");
    setPdfs([]);

    try {
      const response = await fetch(`/api/conversations/${conversationId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Could not load this chat.");
      }

      const loaded: Message[] = (data.messages || []).map(
        (message: { id: string; role: "user" | "assistant"; content: string }) =>
          message
      );

      setActiveConversationId(conversationId);
      setMessages(loaded.length ? loaded : [GREETING]);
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
        setMessages([GREETING]);
        setPdfs([]);
        setInput("");
      }
    } catch (error) {
      setError((error as Error).message);
    }
  }

  function startNewChat() {
    setActiveConversationId(null);
    setMessages([GREETING]);
    setPdfs([]);
    setInput("");
    setError("");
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

      setPdfs(uploaded);
      setMessages((messages) => [
        ...messages,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `${uploaded.length} PDF${
            uploaded.length === 1 ? "" : "s"
          } uploaded. Ask me about the document.`,
        },
      ]);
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
    if (!question || loading) return;

    setMessages((messages) => [
      ...messages,
      {
        id: crypto.randomUUID(),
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
          documentIds: pdfs.map((pdf) => pdf.id),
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
          content: data.answer || "Not found in pdf.",
        },
      ]);

      if (data.conversationId) {
        setActiveConversationId(data.conversationId);
        void loadConversations();
      }
    } catch (error) {
      const message = (error as Error).message;
      setError(message);
      setMessages((messages) => [
        ...messages,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: message,
        },
      ]);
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
    <main className="flex h-screen bg-[#09090b] text-white">
      <aside
        className={`${
          sidebarOpen ? "w-72" : "w-0 overflow-hidden"
        } flex flex-col border-r border-white/10 bg-[#0c0c0e] transition-all duration-300`}
      >
        <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-4">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-black">
              <FileText size={16} />
            </span>
            DocMind
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <button
            type="button"
            onClick={startNewChat}
            className="flex w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm hover:bg-white/[0.06]"
          >
            <Plus size={16} />
            New chat
          </button>

          <p className="mt-6 px-2 text-xs uppercase tracking-wider text-zinc-600">
            Recent
          </p>

          {conversations.length === 0 && (
            <p className="mt-2 px-2 text-xs text-zinc-600">
              Your chats will show up here.
            </p>
          )}

{conversations.map((conversation) => (
  <div
    key={conversation.id}
    className={`group mt-1 flex w-full items-center gap-1 rounded-lg transition-colors ${
      conversation.id === activeConversationId
        ? "bg-white/[0.08] text-white"
        : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
    }`}
  >
    <button
      type="button"
      onClick={() => openConversation(conversation.id)}
      className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left text-sm"
    >
      <MessageSquare size={15} className="shrink-0" />
      <span className="truncate">{conversation.title}</span>
    </button>

    <button
      type="button"
      onClick={(e) => deleteChat(e, conversation.id)}
      className="mr-1 rounded-md p-1.5 text-zinc-500 opacity-0 transition-opacity hover:bg-red-500/10 hover:text-red-300 group-hover:opacity-100"
      aria-label={`Delete ${conversation.title}`}
      title="Delete chat"
    >
      <Trash2 size={14} />
    </button>
  </div>
))}
        </div>

        <div className="relative shrink-0 border-t border-white/10 p-3">
          {userMenuOpen && (
            <div className="absolute bottom-[76px] left-3 right-3 overflow-hidden rounded-xl border border-white/10 bg-[#151518] shadow-2xl">
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2 px-3 py-3 text-sm text-zinc-300 hover:bg-white/[0.06] hover:text-white"
              >
                <LogOut size={16} />
                Log out
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setUserMenuOpen((value) => !value)}
            className="flex w-full items-center justify-between rounded-xl px-2 py-2 hover:bg-white/[0.06]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black">
                <User size={16} />
              </div>

              <div className="min-w-0 text-left">
                <p className="truncate text-sm font-medium text-white">{userName}</p>
                <p className="truncate text-xs text-zinc-500">{userEmail}</p>
              </div>
            </div>

            <ChevronUp
              size={16}
              className={`shrink-0 text-zinc-500 transition-transform ${
                userMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-[#09090b]/80 px-4 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((value) => !value)}
              className="rounded-lg p-2 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <Menu size={18} />
            </button>

            <div>
              <h1 className="text-sm font-medium">PDF Chat</h1>
              <p className="text-xs text-zinc-500">Strict document-grounded answers</p>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {loadingConversation ? (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-zinc-400">
                  <Loader2 size={16} className="animate-spin" />
                  Loading chat
                </div>
              </div>
            ) : (
              <>
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                        message.role === "user"
                          ? "bg-white text-black"
                          : "border border-white/10 bg-white/[0.04] text-zinc-200"
                      }`}
                    >
                      {message.role === "assistant" ? (
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            h1: ({ children }) => (
                              <h1 className="mb-3 text-lg font-semibold leading-7 text-white">
                                {children}
                              </h1>
                            ),
                            h2: ({ children }) => (
                              <h2 className="mb-2 mt-4 text-base font-semibold leading-6 text-white first:mt-0">
                                {children}
                              </h2>
                            ),
                            h3: ({ children }) => (
                              <h3 className="mb-2 mt-3 text-sm font-semibold leading-6 text-white first:mt-0">
                                {children}
                              </h3>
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
                              <strong className="font-semibold text-white">{children}</strong>
                            ),
                            // Fenced code blocks come through with a
                            // `language-xxx` className; inline code does not.
                            code: ({ className, children }) => {
                              const match = /language-(\w+)/.exec(className || "");
                              const codeString = String(children).replace(/\n$/, "");

                              if (match) {
                                return (
                                  <code className="block overflow-x-auto whitespace-pre text-xs text-zinc-100">
                                    {codeString}
                                  </code>
                                );
                              }

                              return (
                                <code className="rounded bg-white/10 px-1.5 py-0.5 text-[0.9em] text-zinc-100">
                                  {children}
                                </code>
                              );
                            },
                            pre: ({ children }) => (
                              <pre className="mb-3 overflow-x-auto rounded-lg border border-white/10 bg-black/30 p-3 last:mb-0">
                                {children}
                              </pre>
                            ),
                            table: ({ children }) => (
                              <div className="mb-3 overflow-x-auto rounded-lg border border-white/10 last:mb-0">
                                <table className="w-full border-collapse text-left text-sm">
                                  {children}
                                </table>
                              </div>
                            ),
                            thead: ({ children }) => (
                              <thead className="bg-white/[0.06]">{children}</thead>
                            ),
                            tbody: ({ children }) => <tbody>{children}</tbody>,
                            tr: ({ children }) => (
                              <tr className="border-b border-white/10 last:border-b-0">
                                {children}
                              </tr>
                            ),
                            th: ({ children }) => (
                              <th className="border-r border-white/10 px-3 py-2 font-semibold text-white last:border-r-0">
                                {children}
                              </th>
                            ),
                            td: ({ children }) => (
                              <td className="border-r border-white/10 px-3 py-2 align-top text-zinc-200 last:border-r-0">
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
                    <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-zinc-400">
                      <Loader2 size={16} className="animate-spin" />
                      Reading context
                    </div>
                  </div>
                )}

                <div ref={endRef} />
              </>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-white/10 bg-[#0c0c0e] p-4">
          <div className="mx-auto max-w-3xl">
            {error && (
              <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                {error}
              </div>
            )}

            {pdfs.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {pdfs.map((pdf) => (
                  <div
                    key={pdf.id}
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-xs text-zinc-300"
                  >
                    <FileText size={13} />
                    <span className="max-w-[220px] truncate">{pdf.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPdfs((pdfs) => pdfs.filter((item) => item.id !== pdf.id))
                      }
                      className="rounded p-0.5 text-zinc-500 hover:bg-white/10 hover:text-white"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={send}
              className="rounded-2xl border border-white/10 bg-[#111113] p-2"
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                rows={2}
                placeholder="Ask anything about your PDF..."
                className="w-full resize-none bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-zinc-600"
              />

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-50"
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
                  disabled={!input.trim() || loading}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-black hover:bg-zinc-200 disabled:opacity-40"
                >
                  <Send size={16} />
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}