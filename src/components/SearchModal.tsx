import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Mic,
  Scan,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { jarvisAudio } from '../utils/audioFx';
import { openExternalWebOrApp } from '../utils/androidBridge';
import { getJarvisApiBaseUrls } from '../utils/localCommandParser';
import { resolveInstantKnowledgeAnswer, resolveLiveKnowledgeAnswer } from '../utils/knowledgeEngine';

interface SearchHistoryEntry {
  id: string;
  query: string;
  timestamp: number;
}

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLens: () => void;
  onSpeakReply: (text: string, overrideLangCode?: string) => void;
  activeLanguage: string;
  activeLanguageCode: string;
}

const HISTORY_STORAGE_KEY = 'jarvis_search_page_history';

const SEARCH_LANGUAGES = [
  { label: 'Any Language', code: '' },
  { label: 'English', code: 'en-US' },
  { label: 'हिन्दी', code: 'hi-IN' },
  { label: 'मराठी', code: 'mr-IN' },
  { label: 'اردو', code: 'ur-PK' },
  { label: 'বাংলা', code: 'bn-IN' },
  { label: 'தமிழ்', code: 'ta-IN' },
  { label: 'العربية', code: 'ar-SA' },
];

function detectQueryLangCode(query: string, selectedCode: string, fallbackCode: string): string {
  if (selectedCode) return selectedCode;
  if (/[\u0900-\u097F]/.test(query)) return 'hi-IN';
  if (/[\u0980-\u09FF]/.test(query)) return 'bn-IN';
  if (/[\u0B80-\u0BFF]/.test(query)) return 'ta-IN';
  if (/[\u0600-\u06FF]/.test(query)) return 'ur-PK';
  return fallbackCode || 'en-US';
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onOpenLens,
  onSpeakReply,
  activeLanguage,
  activeLanguageCode,
}) => {
  const [query, setQuery] = useState<string>('');
  const [submittedQuery, setSubmittedQuery] = useState<string>('');
  const [selectedLangCode, setSelectedLangCode] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isMicActive, setIsMicActive] = useState<boolean>(false);
  const [copiedAnswer, setCopiedAnswer] = useState<boolean>(false);
  const [answerResult, setAnswerResult] = useState<{
    spokenText: string;
    englishText: string;
    isOfflineFallback?: boolean;
  } | null>(null);
  const [history, setHistory] = useState<SearchHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (isOpen) {
      const t = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 80);
      return () => window.clearTimeout(t);
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
      }
      setIsMicActive(false);
    }
  }, [isOpen]);

  const persistHistory = (next: SearchHistoryEntry[]) => {
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const addHistoryItem = (qText: string) => {
    const clean = qText.trim();
    if (!clean) return;
    const filtered = history.filter((item) => item.query.toLowerCase() !== clean.toLowerCase());
    const next: SearchHistoryEntry[] = [
      { id: `sq-${Date.now()}`, query: clean, timestamp: Date.now() },
      ...filtered,
    ].slice(0, 12);
    persistHistory(next);
  };

  const removeHistoryItem = (id: string) => {
    persistHistory(history.filter((h) => h.id !== id));
  };

  const runSearch = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    jarvisAudio.playTerminalTick();
    setQuery(clean);
    setSubmittedQuery(clean);
    setIsSearching(true);
    setCopiedAnswer(false);
    addHistoryItem(clean);

    const effectiveLangCode = detectQueryLangCode(clean, selectedLangCode, activeLanguageCode);
    const chosenLangObj = SEARCH_LANGUAGES.find((l) => l.code === selectedLangCode);
    const effectiveLanguageName =
      chosenLangObj && chosenLangObj.code ? chosenLangObj.label : activeLanguage || 'English';

    try {
      // 1. Instant local offline answer when available
      const instant = resolveInstantKnowledgeAnswer(clean, effectiveLanguageName);
      if (instant?.answer) {
        setAnswerResult({
          spokenText: instant.answer,
          englishText: instant.answer,
        });
        setIsSearching(false);
        return;
      }

      // 2. If offline, try local web knowledge or clearly display offline fallback
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setAnswerResult({
          spokenText:
            'Internet is currently turned off. Connect Wi-Fi or Mobile Data to fetch live search results, or open Google once back online.',
          englishText: 'Offline — live web search needs Wi-Fi or Mobile Data.',
          isOfflineFallback: true,
        });
        setIsSearching(false);
        return;
      }

      // 3. Query J.A.R.V.I.S. Neural Search Backend (multilingual AI response)
      const bases = getJarvisApiBaseUrls();
      for (const apiBase of bases) {
        try {
          const res = await fetch(`${apiBase}/api/jarvis/process`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transcript: clean,
              activeLanguage: effectiveLanguageName,
              activeLanguageCode: effectiveLangCode,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const spoken = String(data?.spokenReply || data?.englishAction || '').trim();
            const english = String(data?.englishAction || spoken).trim();
            if (spoken || english) {
              setAnswerResult({
                spokenText: spoken || english,
                englishText: english || spoken,
              });
              jarvisAudio.playTaskSuccess();
              setIsSearching(false);
              return;
            }
          }
        } catch {}
      }

      // 4. Direct live Wikipedia/DuckDuckGo fallback if backend is unreachable
      const liveAns = await resolveLiveKnowledgeAnswer(clean, effectiveLanguageName);
      if (liveAns?.answer) {
        setAnswerResult({
          spokenText: liveAns.answer,
          englishText: liveAns.answer,
        });
        jarvisAudio.playTaskSuccess();
      } else {
        setAnswerResult({
          spokenText: `No instant summary returned for "${clean}". Tap "Open on Google" below for full web results.`,
          englishText: `Open Google web results for "${clean}".`,
        });
      }
    } finally {
      setIsSearching(false);
    }
  };

  const toggleVoiceSearch = () => {
    if (isMicActive && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
      setIsMicActive(false);
      return;
    }

    const WinAny = window as any;
    const SpeechRec = WinAny.SpeechRecognition || WinAny.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = selectedLangCode || activeLanguageCode || 'en-US';
      recognitionRef.current = rec;
      setIsMicActive(true);
      jarvisAudio.playWakeWordDetected();

      let latestTranscript = '';
      rec.onresult = (event: any) => {
        const res = event.results?.[event.resultIndex];
        if (!res) return;
        const transcript = String(res[0]?.transcript || '').trim();
        if (transcript) {
          latestTranscript = transcript;
          setQuery(transcript);
        }
        if (res.isFinal && transcript) {
          setIsMicActive(false);
          recognitionRef.current = null;
          runSearch(transcript);
        }
      };

      rec.onerror = () => {
        setIsMicActive(false);
        recognitionRef.current = null;
      };

      rec.onend = () => {
        setIsMicActive(false);
        recognitionRef.current = null;
        if (latestTranscript && !submittedQuery) {
          setQuery(latestTranscript);
        }
      };

      rec.start();
    } catch {
      setIsMicActive(false);
      recognitionRef.current = null;
    }
  };

  const openOnGoogleWeb = (qText: string) => {
    const clean = qText.trim();
    if (!clean) return;
    openExternalWebOrApp(`https://www.google.com/search?q=${encodeURIComponent(clean)}`);
  };

  const handleCopyAnswer = async () => {
    if (!answerResult?.spokenText) return;
    try {
      await navigator.clipboard.writeText(answerResult.spokenText);
      setCopiedAnswer(true);
      window.setTimeout(() => setCopiedAnswer(false), 1800);
    } catch {}
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#050a14] text-slate-100 flex flex-col">
      {/* Top Clean Google-Style Blank Page Search Bar */}
      <header className="px-3 sm:px-6 pt-3 pb-3 border-b border-slate-800/80 bg-[#070d1b]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="max-w-3xl mx-auto flex items-center gap-1.5 rounded-full bg-slate-900 border border-slate-700/80 focus-within:border-cyan-400 px-2 py-1 shadow-[0_6px_28px_rgba(0,0,0,0.45)]"
        >
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Back"
            aria-label="Close Search"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <Search className="w-4 h-4 text-cyan-400 shrink-0 hidden sm:block" />

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isMicActive ? 'Listening... speak in any language' : 'Search anything in any language...'}
            className="flex-1 min-w-0 bg-transparent px-2 py-2.5 text-sm sm:text-base text-white placeholder:text-slate-400 focus:outline-none"
            autoComplete="off"
            enterKeyHint="search"
          />

          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSubmittedQuery('');
                setAnswerResult(null);
                inputRef.current?.focus();
              }}
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="Clear search"
              aria-label="Clear"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Voice Search Mic Button */}
          <button
            type="button"
            onClick={toggleVoiceSearch}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isMicActive
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-cyan-300 hover:bg-slate-800'
            }`}
            title="Voice Search in any language"
            aria-label="Voice Search"
          >
            {isMicActive ? <Mic className="w-5 h-5 animate-pulse" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Direct Camera Lens Trigger right beside Mic */}
          <button
            type="button"
            onClick={() => {
              jarvisAudio.playTerminalTick();
              onOpenLens();
            }}
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-cyan-300 hover:bg-slate-800 transition-colors cursor-pointer"
            title="Open J.A.R.V.I.S. Lens"
            aria-label="Camera Lens"
          >
            <Scan className="w-5 h-5" />
          </button>
        </form>

        {/* Multilingual Language Selector Strip */}
        <div className="max-w-3xl mx-auto mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {SEARCH_LANGUAGES.map((lang) => {
            const active = selectedLangCode === lang.code;
            return (
              <button
                key={lang.label}
                type="button"
                onClick={() => setSelectedLangCode(lang.code)}
                className={`min-h-[34px] shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-black font-semibold'
                    : 'bg-slate-900/90 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Clean Blank Search Canvas */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-3xl mx-auto">
          {isSearching && (
            <div className="py-12 flex items-center justify-center gap-3 text-cyan-300">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Searching...</span>
            </div>
          )}

          {!isSearching && answerResult && submittedQuery && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                <div className="flex items-center gap-2 text-cyan-300 text-xs font-semibold">
                  <Sparkles className="w-4 h-4" />
                  <span>Direct Answer</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyAnswer}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedAnswer ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedAnswer ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSpeakReply(
                        answerResult.spokenText,
                        detectQueryLangCode(submittedQuery, selectedLangCode, activeLanguageCode)
                      )
                    }
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-cyan-950/70 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-200 text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Speak</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-4 sm:p-5 space-y-3">
                <p className="text-base text-slate-100 leading-relaxed whitespace-pre-wrap">
                  {answerResult.spokenText}
                </p>
                {answerResult.englishText && answerResult.englishText !== answerResult.spokenText && (
                  <p className="text-xs text-slate-400 border-t border-slate-800 pt-2.5 leading-relaxed">
                    {answerResult.englishText}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => openOnGoogleWeb(submittedQuery)}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Globe className="w-4 h-4" />
                  <span>Open on Google</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Blank Home State: Recent Search History or Clean Empty Space */}
          {!isSearching && !answerResult && (
            <div className="space-y-4">
              {history.length > 0 ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between px-1 pb-2">
                    <span className="text-xs font-medium text-slate-400">Recent searches</span>
                    <button
                      type="button"
                      onClick={() => persistHistory([])}
                      className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>
                  <div className="divide-y divide-slate-800/70">
                    {history.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-1">
                        <button
                          type="button"
                          onClick={() => runSearch(item.query)}
                          className="flex-1 min-h-[44px] flex items-center gap-3 text-left text-sm text-slate-200 hover:text-white px-2 rounded-lg hover:bg-slate-900/60 cursor-pointer"
                        >
                          <Clock className="w-4 h-4 text-slate-500 shrink-0" />
                          <span className="truncate">{item.query}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeHistoryItem(item.id)}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 hover:text-slate-300 cursor-pointer"
                          aria-label="Remove search item"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="py-20 text-center space-y-2">
                  <p className="text-sm text-slate-400">
                    Type in English, Hindi, Hinglish, Marathi, Urdu or any language — or tap Mic / Lens.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
