"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  MessageSquare,
  X,
  Send,
  Plus,
  History,
  ArrowLeft,
  Sparkles,
  AlertCircle,
  ShieldAlert,
  Clock,
  Bot,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { chatService } from "@/services/chatService";
import { cn } from "@/lib/utils";

const MAX_MESSAGE_LENGTH = 1000;

const SUGGESTED_QUESTIONS_BY_ROLE = {
  owner: [
    "Which fees are pending this month?",
    "Give me today's attendance and academy overview",
    "Show students with overdue fees",
    "Who was absent today?",
  ],
  staff: [
    "Which fees are pending this month?",
    "Give me today's attendance and academy overview",
    "Show students with overdue fees",
    "Who was absent today?",
  ],
  teacher: [
    "Who was absent today in my classes?",
    "Show my assigned classes and attendance rates",
    "List exams for my classes",
    "Check today's attendance for my class",
  ],
  parent: [
    "How was my child's attendance this month?",
    "Are there any pending fees for my child?",
    "Show my child's latest published exam results",
    "What are the latest academy notices?",
  ],
};

function formatShortTime(value) {
  if (!value) return "";
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}

export function ChatWidget({ hasMobileBottomNav = false }) {
  const { user, academy } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState("chat"); // "chat" | "history"
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const [conversations, setConversations] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingThread, setLoadingThread] = useState(false);
  const [errorBanner, setErrorBanner] = useState(null); // { kind: 'unavailable' | 'ratelimit' | 'forbidden' | 'error', text: string }

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const localIdRef = useRef(0);

  const role = user?.role || "parent";
  const suggestedQuestions =
    SUGGESTED_QUESTIONS_BY_ROLE[role] || SUGGESTED_QUESTIONS_BY_ROLE.parent;

  useEffect(() => {
    if (isOpen && view === "chat" && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending, isOpen, view]);

  useEffect(() => {
    function handleEscape(e) {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen]);

  const handleApiError = useCallback(
    (err, fallbackMsg) => {
      const status = err?.status;
      const code = err?.code;
      const serverMsg = err?.message || fallbackMsg;

      if (status === 401) {
        setErrorBanner({
          kind: "error",
          text: "Your session has expired. Redirecting to login...",
        });
        toast.error("Session expired. Please sign in again.");
        router.replace("/login?expired=1");
        return;
      }

      if (status === 403) {
        if (code === "MUST_CHANGE_PASSWORD") {
          router.replace("/change-password");
          return;
        }
        setErrorBanner({
          kind: "forbidden",
          text: serverMsg || "Access denied. You do not have permission for this action.",
        });
        toast.error(serverMsg || "Access denied.");
        return;
      }

      if (status === 503) {
        setErrorBanner({
          kind: "unavailable",
          text: "AI assistant is not configured yet on the server. Please contact your academy administrator.",
        });
        return;
      }

      if (status === 429) {
        setErrorBanner({
          kind: "ratelimit",
          text: serverMsg || "Rate limit reached. Please wait a moment before sending another message.",
        });
        toast.warning("Chat rate limit reached. Please slow down briefly.");
        return;
      }

      setErrorBanner({
        kind: "error",
        text: serverMsg || fallbackMsg || "Something went wrong. Please try again.",
      });
      toast.error(serverMsg || fallbackMsg || "Failed to reach assistant.");
    },
    [router, toast]
  );

  const loadConversations = useCallback(async () => {
    setLoadingHistory(true);
    setErrorBanner(null);
    try {
      const res = await chatService.listConversations({ page: 1, limit: 25 });
      setConversations(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      handleApiError(err, "Could not load past conversations.");
    } finally {
      setLoadingHistory(false);
    }
  }, [handleApiError]);

  const handleTogglePanel = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => inputRef.current?.focus(), 120);
      }
      return next;
    });
  };

  const handleNewChat = () => {
    setConversationId(null);
    setMessages([]);
    setErrorBanner(null);
    setView("chat");
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleOpenHistory = () => {
    setView("history");
    loadConversations();
  };

  const handleSelectConversation = async (convId) => {
    setLoadingThread(true);
    setErrorBanner(null);
    setView("chat");
    try {
      const res = await chatService.getConversation(convId);
      const data = res?.data;
      if (data) {
        setConversationId(data.id);
        setMessages(
          Array.isArray(data.messages)
            ? data.messages.map((m) => ({
                id: m.id,
                role: m.role,
                content: String(m.content || ""),
                createdAt: m.createdAt,
              }))
            : []
        );
      }
    } catch (err) {
      handleApiError(err, "Unable to open this conversation.");
    } finally {
      setLoadingThread(false);
    }
  };

  const sendPrompt = async (rawText) => {
    const trimmed = String(rawText || "").trim();
    if (!trimmed || sending) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setErrorBanner({
        kind: "error",
        text: `Message must not exceed ${MAX_MESSAGE_LENGTH} characters.`,
      });
      return;
    }

    setErrorBanner(null);
    setView("chat");

    localIdRef.current += 1;
    const optimisticUserMsg = {
      id: `local-user-${localIdRef.current}`,
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await chatService.sendMessage({
        message: trimmed,
        conversationId: conversationId || undefined,
      });

      const data = res?.data;
      if (data) {
        if (data.conversationId) {
          setConversationId(data.conversationId);
        }
        localIdRef.current += 1;
        setMessages((prev) => [
          ...prev,
          {
            id: data.messageId || `local-assistant-${localIdRef.current}`,
            role: "assistant",
            content: String(data.reply || ""),
          },
        ]);
      }
    } catch (err) {
      handleApiError(err, "Could not get a response from the assistant.");
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendPrompt(input);
    }
  };

  if (!user) return null;

  return (
    <>
      {/* Floating Toggle Button + Label Pill */}
      <div
        className={cn(
          "fixed right-4 sm:right-6 z-50 flex items-center gap-2.5",
          hasMobileBottomNav ? "bottom-20 md:bottom-6" : "bottom-5 sm:bottom-6"
        )}
      >
        {!isOpen && (
          <button
            type="button"
            onClick={handleTogglePanel}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 shadow-lg transition-all duration-200 hover:bg-slate-50 hover:text-slate-900 active:scale-95 dark:border-slate-700 dark:bg-[#131A2E] dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Need Help? Chat with us
          </button>
        )}

        <button
          type="button"
          onClick={handleTogglePanel}
          aria-label={isOpen ? "Close academy assistant" : "Open academy assistant"}
          aria-expanded={isOpen}
          className={cn(
            "flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl shadow-lg transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-[#0B1020]",
            isOpen
              ? "bg-slate-800 text-white hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600"
              : "bg-gradient-to-br from-primary-600 to-accent-600 text-white hover:brightness-110 active:scale-95"
          )}
        >
          {isOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <MessageSquare className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Slide-up Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-label="Academy AI Assistant"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className={cn(
              "fixed right-3 left-3 sm:left-auto sm:right-6 z-50 flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#131A2E]",
              "sm:w-[400px] sm:max-w-[calc(100vw-3rem)] h-[min(72vh,560px)]",
              hasMobileBottomNav ? "bottom-36 md:bottom-22" : "bottom-20 sm:bottom-22"
            )}
          >
            {/* Header */}
            <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-[#0F172A]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-accent-600 text-white shadow-xs">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-heading text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    Academy Assistant
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {academy?.name || "Read-only helper"} · {role}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleNewChat}
                  title="New chat"
                  aria-label="New chat"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">New</span>
                </button>

                <button
                  type="button"
                  onClick={view === "history" ? () => setView("chat") : handleOpenHistory}
                  title={view === "history" ? "Back to chat" : "Past conversations"}
                  aria-label={view === "history" ? "Back to chat" : "Past conversations"}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors",
                    view === "history"
                      ? "bg-primary-50 text-primary-700 dark:bg-primary-950/60 dark:text-primary-300"
                      : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  )}
                >
                  {view === "history" ? (
                    <ArrowLeft className="h-3.5 w-3.5" />
                  ) : (
                    <History className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {view === "history" ? "Back" : "History"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close chat panel"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Body: Past Conversations OR Active Thread */}
            {view === "history" ? (
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <div className="flex items-center justify-between px-1 pb-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Past Conversations
                  </p>
                  <button
                    type="button"
                    onClick={handleNewChat}
                    className="text-xs font-semibold text-primary-600 hover:text-primary-700 dark:text-primary-400 cursor-pointer"
                  >
                    + New chat
                  </button>
                </div>

                {loadingHistory ? (
                  <div className="space-y-2 pt-2">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70"
                      />
                    ))}
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center px-4">
                    <History className="h-8 w-8 text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No past conversations yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Start a new chat to ask questions about your academy data.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-1.5">
                    {conversations.map((conv) => (
                      <li key={conv.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectConversation(conv.id)}
                          className={cn(
                            "w-full text-left rounded-xl border p-3 transition-colors cursor-pointer",
                            Number(conversationId) === Number(conv.id)
                              ? "border-primary-300 bg-primary-50/60 dark:border-primary-800 dark:bg-primary-950/30"
                              : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:bg-slate-800/70"
                          )}
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {conv.title || "Conversation"}
                          </p>
                          <p className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{conv.messageCount ?? 0} messages</span>
                            <span>{formatShortTime(conv.updatedAt || conv.createdAt)}</span>
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {loadingThread ? (
                  <div className="space-y-3 pt-2">
                    <div className="ml-auto h-10 w-2/3 animate-pulse rounded-2xl bg-primary-100 dark:bg-primary-950/50" />
                    <div className="h-16 w-4/5 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/80" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="space-y-4 pt-2">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#0F172A]">
                      <div className="flex items-center gap-2 text-xs font-semibold text-primary-600 dark:text-primary-400">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Ask in English, Urdu, or Roman Urdu</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Answers are read strictly from live academy records authorized for your{" "}
                        <span className="font-semibold">{role}</span> account.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-0.5">
                        Suggested Questions
                      </p>
                      <div className="grid grid-cols-1 gap-1.5">
                        {suggestedQuestions.map((question) => (
                          <button
                            key={question}
                            type="button"
                            disabled={sending}
                            onClick={() => sendPrompt(question)}
                            className="text-left rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-primary-300 hover:bg-primary-50/50 hover:text-primary-700 dark:border-slate-800 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:border-primary-700 dark:hover:bg-primary-950/30 dark:hover:text-primary-300 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {question}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isUser = msg.role === "user";
                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "flex flex-col",
                          isUser ? "items-end" : "items-start"
                        )}
                      >
                        <div
                          className={cn(
                            "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words",
                            isUser
                              ? "bg-primary-600 text-white rounded-br-sm shadow-xs"
                              : "border border-slate-200 bg-slate-50 text-slate-800 rounded-bl-sm dark:border-slate-800 dark:bg-[#0F172A] dark:text-slate-100"
                          )}
                        >
                          {msg.content}
                        </div>
                      </div>
                    );
                  })
                )}

                {/* Typing Indicator */}
                {sending && (
                  <div className="flex items-start">
                    <div
                      aria-label="Assistant is typing"
                      className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-[#0F172A]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce [animation-delay:-0.3s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce [animation-delay:-0.15s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce" />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}

            {/* Inline Status / Error Banner (403 / 429 / 503 / Error) */}
            {errorBanner && (
              <div
                role="alert"
                className={cn(
                  "mx-3 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs",
                  errorBanner.kind === "ratelimit" || errorBanner.kind === "unavailable"
                    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                    : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
                )}
              >
                {errorBanner.kind === "forbidden" ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                ) : errorBanner.kind === "ratelimit" ? (
                  <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <span className="flex-1 leading-snug">{errorBanner.text}</span>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  aria-label="Dismiss error"
                  className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Message Input Form */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#131A2E]"
            >
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  maxLength={MAX_MESSAGE_LENGTH}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask a question..."
                  disabled={sending}
                  aria-label="Chat message input"
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-primary-500 dark:focus:bg-[#0B1020] max-h-24 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white shadow-xs transition-all hover:bg-primary-700 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 px-0.5">
                <span>Read-only · No write actions</span>
                <span>
                  {input.length}/{MAX_MESSAGE_LENGTH}
                </span>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}

export default ChatWidget;
