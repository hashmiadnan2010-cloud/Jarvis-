import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  History,
  Image,
  Loader2,
  Mic,
  PlayCircle,
  Plus,
  Scan,
  Search,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { jarvisAudio } from '../utils/audioFx';
import { jarvisSpeech } from '../utils/speech';
import { openAnyPhoneApp, openExternalWebOrApp, searchInsidePhoneApp } from '../utils/androidBridge';
import { getJarvisApiBaseUrls } from '../utils/localCommandParser';
import { resolveInstantKnowledgeAnswer, resolveLiveKnowledgeAnswer } from '../utils/knowledgeEngine';

type SearchCategory = 'ai_mode' | 'all' | 'videos' | 'images' | 'web';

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
  isSpeaking?: boolean;
  onStopSpeaking?: () => void;
  activeLanguage: string;
  activeLanguageCode: string;
}

const HISTORY_STORAGE_KEY = 'jarvis_search_page_history';

const SEARCH_LANGUAGES = [
  { label: 'Auto', code: '' },
  { label: 'English', code: 'en-US' },
  { label: 'हिन्दी', code: 'hi-IN' },
  { label: 'मराठी', code: 'mr-IN' },
  { label: 'اردو', code: 'ur-PK' },
  { label: 'বাংলা', code: 'bn-IN' },
  { label: 'தமிழ்', code: 'ta-IN' },
  { label: 'العربية', code: 'ar-SA' },
];

const QUICK_PROMPTS = [
  'What is gravitation?',
  'Explain quantum physics in simple Hindi',
];

function detectQueryLangCode(query: string, selectedCode: string, fallbackCode: string): string {
  if (selectedCode) return selectedCode;
  if (/(?:मराठी|आहे|काय|कसे|नाही|सांगा|प्रश्न|उत्तर|मध्ये|साठी|पासून|ळ)/.test(query)) return 'mr-IN';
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
  isSpeaking = false,
  onStopSpeaking,
  activeLanguage,
  activeLanguageCode,
}) => {
  const [query, setQuery] = useState<string>('');
  const [submittedQuery, setSubmittedQuery] = useState<string>('');
  const [selectedLangCode, setSelectedLangCode] = useState<string>('');
  const [showLangDrawer, setShowLangDrawer] = useState<boolean>(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState<boolean>(false);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isMicActive, setIsMicActive] = useState<boolean>(false);
  const [copiedAnswer, setCopiedAnswer] = useState<boolean>(false);
  const [activeCategory, setActiveCategory] = useState<SearchCategory>('ai_mode');
  const [answerResult, setAnswerResult] = useState<{
    spokenText: string;
    englishText: string;
    isOfflineFallback?: boolean;
    intent?: string;
    actionPayload?: {
      appId?: string;
      target?: string;
      searchQuery?: string;
      autoPlayVideo?: boolean;
    };
    quickFollowUps?: string[];
    sources?: Array<{ title: string; url: string }>;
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
  const convHistoryRef = useRef<Array<{ user: string; assistantEnglish: string; assistantHindi: string }>>([]);

  useEffect(() => {
    if (isOpen) {
      const t = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 90);
      return () => window.clearTimeout(t);
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
        jarvisSpeech.resumeAfterExternalMic();
      }
      setIsMicActive(false);
      setShowLangDrawer(false);
      setShowHistoryDrawer(false);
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

  const runSearch = async (rawText: string, fromVoice: boolean = false) => {
    const clean = rawText.trim();
    if (!clean) return;
    onStopSpeaking?.();
    jarvisAudio.playTerminalTick();
    setQuery(clean);
    setSubmittedQuery(clean);
    setShowHistoryDrawer(false);
    setShowLangDrawer(false);
    setIsSearching(true);
    setCopiedAnswer(false);
    setActiveCategory('ai_mode');
    addHistoryItem(clean);

    const effectiveLangCode = detectQueryLangCode(clean, selectedLangCode, activeLanguageCode);
    const chosenLangObj = SEARCH_LANGUAGES.find((l) => l.code === selectedLangCode);
    const effectiveLanguageName =
      chosenLangObj && chosenLangObj.code
        ? chosenLangObj.code === 'mr-IN'
          ? 'Marathi'
          : chosenLangObj.code === 'hi-IN'
          ? 'Hindi'
          : chosenLangObj.label
        : effectiveLangCode.startsWith('mr')
        ? 'Marathi'
        : activeLanguage || 'English';

    const finishWithResult = (resObj: {
      spokenText: string;
      englishText: string;
      isOfflineFallback?: boolean;
      intent?: string;
      actionPayload?: {
        appId?: string;
        target?: string;
        searchQuery?: string;
        autoPlayVideo?: boolean;
      };
      quickFollowUps?: string[];
      sources?: Array<{ title: string; url: string }>;
    }) => {
      setAnswerResult(resObj);
      convHistoryRef.current = [
        ...convHistoryRef.current.slice(-4),
        {
          user: clean,
          assistantEnglish: resObj.englishText || resObj.spokenText,
          assistantHindi: resObj.spokenText,
        },
      ];
      if (fromVoice && resObj.spokenText) {
        onSpeakReply(resObj.spokenText, effectiveLangCode);
      }
      const ap = resObj.actionPayload;
      if (resObj.intent === 'SEARCH_WEB' && ap?.searchQuery && ap?.autoPlayVideo) {
        searchInsidePhoneApp(String(ap.appId || 'youtube'), ap.searchQuery, true);
      } else if (resObj.intent === 'LAUNCH_APP' && (ap?.appId || ap?.target)) {
        openAnyPhoneApp(String(ap.target || ap.appId), String(ap.appId || ''));
      }
    };

    try {
      const instant = resolveInstantKnowledgeAnswer(clean, effectiveLangCode);
      if (instant?.answer) {
        finishWithResult({
          spokenText: instant.answer,
          englishText: instant.answer,
        });
        setIsSearching(false);
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        finishWithResult({
          spokenText:
            'Internet is currently turned off. Connect Wi-Fi or Mobile Data for live search, or open Google once online.',
          englishText: 'Offline — connect internet for live results.',
          isOfflineFallback: true,
        });
        setIsSearching(false);
        return;
      }

      const isActionOrProblemQuery =
        /\b(youtube|video|videos|tutorial|play|lagao|laga\s*do|chalao|chala\s*do|dikhao|app|kaise|kaisa|kaisi|editing|edit|kahan|kaunsa|kaun\s*sa|movie|anime|haan|yes|open|install|download)\b/i.test(
          clean
        ) ||
        /यूट्यूब|वीडियो|ट्यूटोरियल|प्ले|लगाओ|चलाओ|दिखाओ|ऐप|कैसे|कैसा|कैसी|एडिटिंग|कहाँ|कहां|कौन\s*सा|मूवी|एनिमे|हाँ|खोलो/.test(
          clean
        ) ||
        clean.split(/\s+/).length > 6;

      const bases = getJarvisApiBaseUrls();
      const apiPromise = (async () => {
        for (const apiBase of bases) {
          const controller = new AbortController();
          const tid = window.setTimeout(() => controller.abort(), 7000);
          try {
            const res = await fetch(`${apiBase}/api/jarvis/process`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({
                command: clean,
                activeLanguage: effectiveLanguageName,
                activeLanguageCode: effectiveLangCode,
                conversationHistory: convHistoryRef.current,
              }),
            });
            window.clearTimeout(tid);
            if (res.ok) {
              const data = await res.json();
              const spoken = String(
                data?.hindiVoiceReply || data?.spokenReply || data?.englishActionSummary || data?.englishAction || ''
              ).trim();
              const english = String(data?.englishActionSummary || data?.englishAction || spoken).trim();
              if (spoken || english) {
                return {
                  spokenText: spoken || english,
                  englishText: english || spoken,
                  intent: String(data?.intent || 'GENERAL_CONVERSATION'),
                  actionPayload:
                    data?.actionPayload && typeof data.actionPayload === 'object' ? data.actionPayload : undefined,
                  quickFollowUps: Array.isArray(data?.quickFollowUps) ? data.quickFollowUps : undefined,
                  sources: Array.isArray(data?.sources)
                    ? data.sources.filter((s: any) => s?.title && /^https?:\/\//i.test(String(s?.url || '')))
                    : undefined,
                };
              }
            }
          } catch {
            window.clearTimeout(tid);
          }
        }
        return null;
      })();

      const livePromise = isActionOrProblemQuery
        ? Promise.resolve(null)
        : resolveLiveKnowledgeAnswer(clean, effectiveLangCode);

      const first = await Promise.race([
        apiPromise.then((res) => (res ? { kind: 'api' as const, res } : null)),
        livePromise.then((live) => (live?.answer ? { kind: 'live' as const, live } : null)),
      ]);

      if (first?.kind === 'api') {
        finishWithResult(first.res);
        jarvisAudio.playTaskSuccess();
        setIsSearching(false);
        return;
      }
      if (first?.kind === 'live') {
        finishWithResult({
          spokenText: first.live.answer,
          englishText: first.live.answer,
        });
        jarvisAudio.playTaskSuccess();
        setIsSearching(false);
        return;
      }

      const [apiRes, liveRes] = await Promise.all([apiPromise, livePromise]);
      if (apiRes) {
        finishWithResult(apiRes);
        jarvisAudio.playTaskSuccess();
      } else if (liveRes?.answer) {
        finishWithResult({
          spokenText: liveRes.answer,
          englishText: liveRes.answer,
        });
        jarvisAudio.playTaskSuccess();
      } else {
        finishWithResult({
          spokenText: `Sir, I could not fetch an instant summary for "${clean}" right now. For full details, tap Open on Google below.`,
          englishText: `For full details on "${clean}", tap Open on Google below.`,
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
      jarvisSpeech.resumeAfterExternalMic();
      return;
    }

    const WinAny = window as any;
    const SpeechRec = WinAny.SpeechRecognition || WinAny.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      jarvisSpeech.pauseForExternalMic();
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = selectedLangCode || activeLanguageCode || 'en-IN';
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
          jarvisSpeech.resumeAfterExternalMic();
          runSearch(transcript, true);
        }
      };

      rec.onerror = () => {
        setIsMicActive(false);
        recognitionRef.current = null;
        jarvisSpeech.resumeAfterExternalMic();
      };

      rec.onend = () => {
        setIsMicActive(false);
        recognitionRef.current = null;
        jarvisSpeech.resumeAfterExternalMic();
        if (latestTranscript && !submittedQuery) {
          setQuery(latestTranscript);
        }
      };

      rec.start();
    } catch {
      setIsMicActive(false);
      recognitionRef.current = null;
      jarvisSpeech.resumeAfterExternalMic();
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

  const selectedLangObj = SEARCH_LANGUAGES.find((l) => l.code === selectedLangCode);

  return (
    <div className="fixed inset-0 z-50 w-full max-w-full overflow-hidden bg-[#1A1B1E] text-[#E8EAED] flex flex-col">
      {/* Clean Google-AI Top Bar: History | Centered J.A.R.V.I.S. Emblem | Close Chevron */}
      <header className="px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => setShowHistoryDrawer((v) => !v)}
          className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            showHistoryDrawer
              ? 'bg-[#2E3036] text-white'
              : 'text-[#C4C7C5] hover:bg-[#28292D] hover:text-white'
          }`}
          title="Recent searches"
          aria-label="Recent searches"
        >
          <History className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full border border-cyan-400/70 bg-cyan-950/50 flex items-center justify-center shadow-[0_0_12px_rgba(34,211,238,0.28)]">
            <span className="font-orbitron font-bold text-xs text-cyan-300">J</span>
          </div>
          <span className="text-sm font-medium tracking-wide text-[#E8EAED]">J.A.R.V.I.S.</span>
          {selectedLangObj && selectedLangObj.code && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#28292D] text-cyan-300 border border-white/10">
              {selectedLangObj.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isSpeaking && (
            <button
              type="button"
              onClick={() => onStopSpeaking?.()}
              className="min-h-[38px] px-3 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow"
              title="Stop speaking"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onStopSpeaking?.();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#C4C7C5] hover:bg-[#28292D] hover:text-white transition-colors cursor-pointer"
            title="Close Search"
            aria-label="Close Search"
          >
            <ChevronDown className="w-6 h-6" />
          </button>
        </div>
      </header>

      {/* Center Blank Search Canvas */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 flex flex-col">
        <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col">
          {/* History Drawer (only shown on tap so default canvas stays clean blank) */}
          {showHistoryDrawer && (
            <div className="mt-2 mb-4 rounded-2xl bg-[#242529] border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-medium text-[#9AA0A6]">Recent searches</span>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => persistHistory([])}
                    className="text-xs text-[#9AA0A6] hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear all</span>
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-[#9AA0A6] px-1 py-2">No recent searches yet.</p>
              ) : (
                <div className="divide-y divide-white/5 max-h-56 overflow-y-auto">
                  {history.map((item) => (
                    <div key={item.id} className="flex items-center justify-between py-0.5">
                      <button
                        type="button"
                        onClick={() => runSearch(item.query)}
                        className="flex-1 min-h-[40px] flex items-center gap-3 text-left text-sm text-[#E8EAED] hover:text-white px-2 rounded-lg hover:bg-white/5 cursor-pointer min-w-0"
                      >
                        <Clock className="w-4 h-4 text-[#9AA0A6] shrink-0" />
                        <span className="truncate">{item.query}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeHistoryItem(item.id)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#9AA0A6] hover:text-white cursor-pointer"
                        aria-label="Remove item"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Searching Spinner */}
          {isSearching && (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-10 text-cyan-300">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span className="text-sm text-[#C4C7C5]">Thinking...</span>
            </div>
          )}

          {/* Answer View */}
          {!isSearching && answerResult && submittedQuery && (
            <div className="py-4 space-y-4">
              {/* Google-Style Category Tabs (AI Mode | All | Videos | Images | Web) */}
              <div className="flex items-center gap-5 border-b border-white/10 overflow-x-auto text-xs sm:text-sm font-medium px-1">
                {(
                  [
                    { id: 'ai_mode', label: 'AI Mode' },
                    { id: 'all', label: 'All' },
                    { id: 'videos', label: 'Videos' },
                    { id: 'images', label: 'Images' },
                    { id: 'web', label: 'Web' },
                  ] as Array<{ id: SearchCategory; label: string }>
                ).map((tab) => {
                  const isSel = activeCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveCategory(tab.id)}
                      className={`min-h-[40px] pb-2 border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                        isSel
                          ? 'border-[#8AB4F8] text-[#8AB4F8]'
                          : 'border-transparent text-[#9AA0A6] hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <div className="flex items-center gap-2 text-cyan-300 text-xs font-medium min-w-0">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span className="truncate">{submittedQuery}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyAnswer}
                    className="min-h-[36px] px-2.5 py-1 rounded-full bg-[#28292D] hover:bg-[#33353A] text-[#E8EAED] text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedAnswer ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedAnswer ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    data-no-mic-kick="true"
                    onClick={() => {
                      if (recognitionRef.current) {
                        try {
                          recognitionRef.current.stop();
                        } catch {}
                        recognitionRef.current = null;
                        setIsMicActive(false);
                        jarvisSpeech.resumeAfterExternalMic();
                      }
                      if (isSpeaking) return;
                      onSpeakReply(
                        answerResult.spokenText,
                        detectQueryLangCode(submittedQuery, selectedLangCode, activeLanguageCode)
                      );
                    }}
                    className={`min-h-[36px] px-2.5 py-1 rounded-full border text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isSpeaking
                        ? 'bg-cyan-500/35 border-cyan-300 text-white shadow-[0_0_12px_rgba(34,211,238,0.4)]'
                        : 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/40 text-cyan-200'
                    }`}
                  >
                    <Volume2 className={`w-3.5 h-3.5 ${isSpeaking ? 'animate-pulse' : ''}`} />
                    <span>{isSpeaking ? 'Speaking...' : 'Speak'}</span>
                  </button>
                  <button
                    type="button"
                    data-no-mic-kick="true"
                    onClick={() => onStopSpeaking?.()}
                    className={`min-h-[36px] px-2.5 py-1 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isSpeaking
                        ? 'bg-red-600 hover:bg-red-500 border-red-400 text-white'
                        : 'bg-[#28292D] hover:bg-red-600/30 border-red-400/40 text-red-300'
                    }`}
                    title="Stop speaking"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </button>
                </div>
              </div>

              {(activeCategory === 'ai_mode' || activeCategory === 'all') && (
                <>
                  <div className="rounded-2xl bg-[#242529] border border-white/10 p-4 sm:p-5 space-y-3">
                    <p className="text-base text-[#E8EAED] leading-relaxed whitespace-pre-wrap">
                      {answerResult.spokenText}
                    </p>
                    {answerResult.englishText && answerResult.englishText !== answerResult.spokenText && (
                      <p className="text-xs text-[#9AA0A6] border-t border-white/10 pt-2.5 leading-relaxed">
                        {answerResult.englishText}
                      </p>
                    )}
                    {answerResult.sources && answerResult.sources.length > 0 && (
                      <div className="border-t border-white/10 pt-2.5 space-y-1.5">
                        <p className="text-[11px] uppercase tracking-wider text-[#9AA0A6]">
                          Verified Web Sources
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {answerResult.sources.map((src, idx) => (
                            <button
                              key={`${src.url}-${idx}`}
                              type="button"
                              onClick={() => openExternalWebOrApp(src.url)}
                              className="px-3 py-1.5 rounded-full bg-[#1A1B1E] hover:bg-[#303238] border border-white/10 text-[11px] text-[#8AB4F8] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Globe className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[200px]">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {answerResult.quickFollowUps && answerResult.quickFollowUps.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] uppercase tracking-wider text-[#9AA0A6] px-1">
                        Next Steps &amp; Follow-Ups
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {answerResult.quickFollowUps.map((followUpText, idx) => (
                          <button
                            key={`${followUpText}-${idx}`}
                            type="button"
                            onClick={() => runSearch(followUpText)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#242529] hover:bg-[#303238] border border-cyan-500/30 text-cyan-200 text-xs transition-colors cursor-pointer text-left"
                          >
                            {followUpText}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeCategory === 'videos' && (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#242529] border border-white/10 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-red-300 text-sm font-medium">
                        <PlayCircle className="w-5 h-5" />
                        <span>YouTube Videos &amp; Tutorials</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          searchInsidePhoneApp(
                            'youtube',
                            String(answerResult.actionPayload?.searchQuery || submittedQuery),
                            true
                          )
                        }
                        className="min-h-[40px] px-4 rounded-full bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <PlayCircle className="w-4 h-4" />
                        <span>Open in YouTube</span>
                      </button>
                    </div>
                    <p className="text-xs text-[#9AA0A6]">
                      Tap any related video topic below to open and play directly on YouTube:
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {[
                        String(answerResult.actionPayload?.searchQuery || submittedQuery),
                        `${submittedQuery} tutorial`,
                        `${submittedQuery} full explanation`,
                      ].map((vq, idx) => (
                        <button
                          key={`${vq}-${idx}`}
                          type="button"
                          onClick={() => searchInsidePhoneApp('youtube', vq, true)}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1A1B1E] hover:bg-[#303238] border border-white/10 flex items-center justify-between text-left text-xs sm:text-sm text-[#E8EAED] cursor-pointer"
                        >
                          <span className="truncate pr-2">{vq}</span>
                          <ExternalLink className="w-4 h-4 text-red-300 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeCategory === 'images' && (
                <div className="rounded-2xl bg-[#242529] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-300 text-sm font-medium">
                    <Image className="w-5 h-5" />
                    <span>Google Images &amp; Visual Lookup</span>
                  </div>
                  <p className="text-xs text-[#9AA0A6]">
                    View real visual photos on Google Images or scan an object from your camera with J.A.R.V.I.S. Lens.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openExternalWebOrApp(
                          `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(submittedQuery)}`
                        )
                      }
                      className="min-h-[44px] px-4 py-2 rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#1A1B1E] font-medium text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Image className="w-4 h-4" />
                      <span>Open Google Images</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        jarvisAudio.playTerminalTick();
                        onOpenLens();
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-full bg-[#1A1B1E] hover:bg-[#303238] border border-white/15 text-[#E8EAED] text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Scan className="w-4 h-4 text-cyan-300" />
                      <span>Scan with Lens</span>
                    </button>
                  </div>
                </div>
              )}

              {activeCategory === 'web' && (
                <div className="rounded-2xl bg-[#242529] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[#8AB4F8] text-sm font-medium">
                    <Globe className="w-5 h-5" />
                    <span>Web Search Results</span>
                  </div>
                  <p className="text-sm text-[#E8EAED] leading-relaxed">
                    {answerResult.englishText || answerResult.spokenText}
                  </p>
                  <button
                    type="button"
                    onClick={() => openOnGoogleWeb(submittedQuery)}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#1A1B1E] font-medium text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Browse Full Google Results</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {answerResult.actionPayload?.searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      const ap = answerResult.actionPayload!;
                      searchInsidePhoneApp(String(ap.appId || 'youtube'), String(ap.searchQuery), true);
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-full bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-200 font-medium text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>
                      {answerResult.actionPayload.appId === 'playstore'
                        ? 'Open on Play Store'
                        : answerResult.actionPayload.appId === 'google'
                        ? 'Open Search'
                        : 'Play on YouTube'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openOnGoogleWeb(submittedQuery)}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#1A1B1E] font-medium text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Globe className="w-4 h-4" />
                  <span>Open on Google</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSubmittedQuery('');
                    setAnswerResult(null);
                    inputRef.current?.focus();
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#28292D] hover:bg-[#33353A] text-[#E8EAED] text-xs sm:text-sm cursor-pointer"
                >
                  New search
                </button>
              </div>
            </div>
          )}

          {/* Clean Blank Home State: Centered "What's on your mind?" + subtle bottom suggestions */}
          {!isSearching && !answerResult && (
            <div className="flex-1 flex flex-col justify-between py-6">
              <div className="flex-1 flex items-center justify-center px-2">
                <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#E8EAED] text-center">
                  What&apos;s on your mind?
                </h2>
              </div>

              <div className="space-y-1 pt-2">
                {QUICK_PROMPTS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => runSearch(suggestion)}
                    className="w-full min-h-[44px] flex items-center gap-3 px-2 py-2 rounded-xl text-left text-sm text-[#BDC1C6] hover:bg-white/5 hover:text-white transition-colors cursor-pointer"
                  >
                    <Search className="w-4 h-4 text-[#9AA0A6] shrink-0" />
                    <span className="truncate">{suggestion}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Expandable Multilingual Language Drawer directly above Composer */}
      {showLangDrawer && (
        <div className="px-3 sm:px-5 pb-2 shrink-0">
          <div className="max-w-2xl mx-auto rounded-2xl bg-[#242529] border border-white/10 p-2.5 flex items-center gap-1.5 overflow-x-auto">
            {SEARCH_LANGUAGES.map((lang) => {
              const active = selectedLangCode === lang.code;
              return (
                <button
                  key={lang.label}
                  type="button"
                  onClick={() => {
                    setSelectedLangCode(lang.code);
                    setShowLangDrawer(false);
                    inputRef.current?.focus();
                  }}
                  className={`min-h-[36px] shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#8AB4F8] text-[#1A1B1E] font-semibold'
                      : 'bg-[#1A1B1E] text-[#C4C7C5] hover:text-white border border-white/10'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Anchored Google AI Mode Rounded Search Composer */}
      <footer className="px-3 sm:px-5 pb-3 pt-1 shrink-0 bg-[#1A1B1E]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
          className="max-w-2xl mx-auto rounded-[28px] bg-[#28292D] border border-white/10 px-4 pt-3 pb-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.45)] space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isMicActive ? 'Listening... speak in any language' : 'Ask anything'}
              className="flex-1 min-w-0 bg-transparent text-base text-[#E8EAED] placeholder:text-[#9AA0A6] focus:outline-none"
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
                className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-[#9AA0A6] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                title="Clear"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between">
            {/* + Language / Options Button Bottom-Left */}
            <button
              type="button"
              onClick={() => setShowLangDrawer((v) => !v)}
              className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                showLangDrawer || selectedLangCode
                  ? 'bg-[#3C4043] text-[#8AB4F8]'
                  : 'text-[#C4C7C5] hover:bg-white/10 hover:text-white'
              }`}
              title="Choose search language"
              aria-label="Language options"
            >
              <Plus className="w-5 h-5" />
            </button>

            {/* Right Icons: Mic | Lens | Send Arrow */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-no-mic-kick="true"
                onClick={toggleVoiceSearch}
                className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isMicActive
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'text-[#C4C7C5] hover:bg-white/10 hover:text-white'
                }`}
                title="Voice search in any language"
                aria-label="Voice search"
              >
                <Mic className={`w-5 h-5 ${isMicActive ? 'animate-pulse' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => {
                  jarvisAudio.playTerminalTick();
                  onOpenLens();
                }}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#C4C7C5] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                title="Open J.A.R.V.I.S. Lens"
                aria-label="Open Lens"
              >
                <Scan className="w-5 h-5" />
              </button>

              <button
                type="submit"
                disabled={!query.trim()}
                className={`min-w-[44px] min-h-[40px] px-3 rounded-full flex items-center justify-center transition-colors ${
                  query.trim()
                    ? 'bg-[#8AB4F8] hover:bg-[#AECBFA] text-[#1A1B1E] cursor-pointer'
                    : 'bg-[#3C4043]/60 text-[#9AA0A6] opacity-60'
                }`}
                title="Search"
                aria-label="Submit search"
              >
                <ArrowUp className="w-5 h-5" />
              </button>
            </div>
          </div>
        </form>
      </footer>
    </div>
  );
};
