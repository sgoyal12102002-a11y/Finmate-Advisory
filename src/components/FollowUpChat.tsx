import React, { useState } from 'react';
import { Loader2, MessageSquare, Send, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { askFollowUpQuestion } from '../lib/apiClient';
import { ChatMessage, DatasetProfile, GeminiAnalysisResult } from '../types/analytics';

interface FollowUpChatProps {
  profile: DatasetProfile;
  analysis: GeminiAnalysisResult | null;
  messages: ChatMessage[];
  onAddMessages: (userMsg: ChatMessage, assistantMsg: ChatMessage) => void;
}

export function FollowUpChat({
  profile,
  analysis,
  messages,
  onAddMessages,
}: FollowUpChatProps) {
  const { getIdToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    setInput('');

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: Date.now(),
    };

    try {
      const token = await getIdToken();
      const answer = await askFollowUpQuestion(
        profile,
        analysis,
        messages,
        trimmed,
        token,
      );
      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: answer,
        timestamp: Date.now(),
      };
      onAddMessages(userMsg, assistantMsg);
    } catch (err) {
      setInput(trimmed);
      setError(err instanceof Error ? err.message : 'Unable to answer follow-up question.');
    } finally {
      setSending(false);
    }
  };

  const suggestions = [
    'Which features have the highest risk of target leakage?',
    'How should I split this dataset for validation?',
    'Which preprocessing step matters most before baseline modeling?',
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-5 z-30 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium shadow-md transition-colors whitespace-nowrap"
      >
        <MessageSquare className="w-4 h-4 shrink-0" />
        <span>Ask about dataset</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/40">
          <div className="w-full max-w-md h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                  Ask a follow-up about your dataset
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Grounded in {profile.fileName} profile &amp; statistics
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close follow-up chat"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ask anything about feature engineering, evaluation metrics, leakage risks, or algorithm trade-offs for this dataset.
                  </p>
                  <div className="space-y-2">
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setInput(s)}
                        className="w-full text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Thinking...</span>
                </div>
              )}

              {error && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question..."
                disabled={sending}
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send question"
                className="p-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
