// Speech Recognition & Speech Synthesis Utility for Jarvis (Web + Android Native Bridge)
import { matchesWakeWord, stripWakeWordPrefixes, getPrimaryWakeDisplay } from './wakeWord';

interface IWindow extends Window {
  SpeechRecognition?: any;
  webkitSpeechRecognition?: any;
}

export interface VoiceOption {
  name: string;
  lang: string;
  isHindi: boolean;
  voice: SpeechSynthesisVoice;
}

export class JarvisSpeechEngine {
  private recognition: any = null;
  private isListeningDesired: boolean = false;
  private isEngineRunning: boolean = false;
  private useNativeAndroidSpeech: boolean = false;
  private wakeWord: string = 'jarvis';
  private onWakeWordTriggered?: () => void;
  private onCommandHeard?: (command: string, wakeWordMatched: boolean) => void;
  private onCommandWindowClosed?: () => void;
  private onListeningStateChanged?: (listening: boolean) => void;
  private onSpeechStart?: () => void;
  private onSpeechEnd?: () => void;
  private onBargeStop?: () => void;
  private autoRestart: boolean = true;
  private isSpeaking: boolean = false;
  private wakeWordActiveUntil: number = 0;
  private silenceTimer: any = null;
  private lastProcessedTranscript: string = '';
  private lastProcessedTime: number = 0;
  private restartTimer: any = null;
  private watchdogTimer: any = null;
  private speechFallbackTimer: any = null;
  private interimCommitTimer: any = null;
  private wakeAckTimer: any = null;
  private lastWakeGlowTime: number = 0;
  private recognitionLang: string = 'en-IN';
  private lastSpokenTextLower: string = '';
  private lastTtsEndAt: number = 0;
  private isWakeAckSpeaking: boolean = false;
  private lastWakeAckAt: number = 0;
  private lastManualOpenAt: number = 0;
  private isPostAnswerFollowUp: boolean = false;
  private activeTtsCallbacks: { onEnd?: () => void } = {};
  private listeningStateDebounceTimer: any = null;
  private lastEmittedListeningState: boolean | null = null;
  private ttsSessionId: number = 0;
  private disableBargeInActive: boolean = false;
  private webTtsQueueTimer: any = null;
  private webTtsKeepAliveTimer: any = null;
  private externalMicPaused: boolean = false;
  private lastNativeStartKickAt: number = 0;
  private activeCloudAudio: HTMLAudioElement | null = null;
  private activeCloudAudioAbort: AbortController | null = null;

  constructor() {
    this.initRecognition();
    this.initNativeAndroidListeners();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {}
    }
  }

  private scheduleSilenceClose(durationMs: number = 15000, followUpMode: boolean = false) {
    clearTimeout(this.silenceTimer);
    this.isPostAnswerFollowUp = followUpMode;
    this.wakeWordActiveUntil = Date.now() + durationMs;
    this.silenceTimer = setTimeout(() => {
      if (this.isSpeaking) {
        this.scheduleSilenceClose(4500, this.isPostAnswerFollowUp);
        return;
      }
      if (this.wakeWordActiveUntil > 0 && Date.now() >= this.wakeWordActiveUntil) {
        this.wakeWordActiveUntil = 0;
        this.isPostAnswerFollowUp = false;
        this.lastProcessedTranscript = '';
        if (typeof window !== 'undefined') {
          window.JarvisAndroid?.closeNativeCommandWindow?.();
        }
        this.onCommandWindowClosed?.();
      }
    }, durationMs + 60);
  }

  public openCommandWindow(durationMs: number = 15000, isManual: boolean = false) {
    this.lastProcessedTranscript = '';
    if (isManual) {
      this.lastManualOpenAt = Date.now();
    }
    if (typeof window !== 'undefined' && this.useNativeAndroidSpeech) {
      window.JarvisAndroid?.openNativeCommandWindow?.(durationMs);
    }
    this.scheduleSilenceClose(durationMs, false);
    this.onWakeWordTriggered?.();
  }

  public closeCommandWindow() {
    clearTimeout(this.silenceTimer);
    clearTimeout(this.interimCommitTimer);
    clearTimeout(this.wakeAckTimer);
    this.wakeWordActiveUntil = 0;
    this.isPostAnswerFollowUp = false;
    this.lastProcessedTranscript = '';
    if (typeof window !== 'undefined' && this.useNativeAndroidSpeech) {
      window.JarvisAndroid?.closeNativeCommandWindow?.();
    }
    this.onCommandWindowClosed?.();
  }

  public isCommandWindowOpen(): boolean {
    return this.wakeWordActiveUntil > 0 && Date.now() < this.wakeWordActiveUntil;
  }

  public wasOpenedManuallyRecently(withinMs: number = 1500): boolean {
    return this.lastManualOpenAt > 0 && Date.now() - this.lastManualOpenAt < withinMs;
  }

  private pickBestTranscriptFromAlternatives(alternatives: string[]): string {
    const cleaned = alternatives.map((a) => String(a || '').trim()).filter(Boolean);
    if (cleaned.length === 0) return '';
    // Prefer any speech recognizer hypothesis that contains the wake word (fixes "service"/"chavis" first-choice errors)
    for (const alt of cleaned) {
      if (this.matchesStrictWakePhrase(alt)) {
        return alt;
      }
    }
    return cleaned[0];
  }

  private matchesStrictWakePhrase(text: string): boolean {
    return matchesWakeWord(text, this.wakeWord);
  }

  private stripWakePrefix(text: string): string {
    return stripWakeWordPrefixes(text, this.wakeWord);
  }

  private emitListeningState(listening: boolean, immediate: boolean = false) {
    clearTimeout(this.listeningStateDebounceTimer);
    if (listening) {
      if (this.lastEmittedListeningState !== true) {
        this.lastEmittedListeningState = true;
        this.onListeningStateChanged?.(true);
      }
      return;
    }
    if (immediate || !this.isListeningDesired) {
      if (this.lastEmittedListeningState !== false) {
        this.lastEmittedListeningState = false;
        this.onListeningStateChanged?.(false);
      }
      return;
    }
    // Debounce transient false drops during continuous native/web speech restarts
    this.listeningStateDebounceTimer = setTimeout(() => {
      if (!this.isEngineRunning && !this.isListeningDesired && this.lastEmittedListeningState !== false) {
        this.lastEmittedListeningState = false;
        this.onListeningStateChanged?.(false);
      }
    }, 950);
  }

  private initNativeAndroidListeners() {
    if (typeof window === 'undefined') return;

    window.addEventListener('jarvis-native-speech', (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;

      if (detail.type === 'state') {
        this.isEngineRunning = Boolean(detail.listening);
        if (this.isListeningDesired && !detail.listening) {
          this.emitListeningState(true);
        } else {
          this.emitListeningState(this.isListeningDesired || Boolean(detail.listening), !this.isListeningDesired);
        }
      } else if (detail.type === 'result') {
        const transcript = String(detail.transcript || '').trim();
        const isFinal = Boolean(detail.isFinal);
        if (this.isSpeaking) {
          if (this.disableBargeInActive) {
            return;
          }
          if (this.isBargeInStopPhrase(transcript)) {
            this.stopSpeaking();
            return;
          }
          const isTtsEcho = this.isTtsEchoOrAckPhrase(transcript);
          if (this.isWakeAckSpeaking) {
            if (!isTtsEcho && (this.matchesStrictWakePhrase(transcript) || (isFinal && this.normalizeForEcho(transcript).split(' ').length >= 2))) {
              this.stopSpeaking();
              this.processRecognizedText(isFinal ? transcript : '', isFinal ? '' : transcript);
            }
            return;
          }
          if (!isTtsEcho && this.matchesStrictWakePhrase(transcript)) {
            this.stopSpeaking();
            this.processRecognizedText(isFinal ? transcript : '', isFinal ? '' : transcript);
          }
          return;
        }
        this.processRecognizedText(isFinal ? transcript : '', isFinal ? '' : transcript);
      }
    });

    window.addEventListener('jarvis-wake-command', (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;
      const command = String(detail.command || '').trim();
      if (command) {
        const now = Date.now();
        this.lastProcessedTranscript = command;
        this.lastProcessedTime = now;
        this.scheduleSilenceClose(15000, false);
        this.onWakeWordTriggered?.();
        this.onCommandHeard?.(command, true);
      } else {
        this.scheduleSilenceClose(15000, false);
        this.onWakeWordTriggered?.();
        this.onCommandHeard?.(getPrimaryWakeDisplay(this.wakeWord), true);
      }
    });

    window.addEventListener('jarvis-barge-stop', () => {
      this.ttsSessionId++;
      clearTimeout(this.speechFallbackTimer);
      clearTimeout(this.webTtsQueueTimer);
      clearInterval(this.webTtsKeepAliveTimer);
      clearTimeout(this.interimCommitTimer);
      clearTimeout(this.wakeAckTimer);
      this.isSpeaking = false;
      this.isWakeAckSpeaking = false;
      this.disableBargeInActive = false;
      this.lastTtsEndAt = Date.now();
      this.lastProcessedTranscript = '';
      this.lastProcessedTime = 0;
      this.activeTtsCallbacks = {};
      this.onSpeechEnd?.();
      // Preserve command window if the user just tapped the in-app mic button
      if (!this.wasOpenedManuallyRecently(1800)) {
        clearTimeout(this.silenceTimer);
        this.wakeWordActiveUntil = 0;
        this.isPostAnswerFollowUp = false;
        this.onBargeStop?.();
      }
    });

    window.addEventListener('jarvis-native-tts', (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;
      if (detail.state === 'start') {
        this.isSpeaking = true;
        window.JarvisAndroid?.setTtsSpeakingState?.(true);
        this.onSpeechStart?.();
      } else if (detail.state === 'end') {
        this.ttsSessionId++;
        clearTimeout(this.speechFallbackTimer);
        clearTimeout(this.webTtsQueueTimer);
        clearInterval(this.webTtsKeepAliveTimer);
        const wasWakeAck = this.isWakeAckSpeaking;
        this.isSpeaking = false;
        this.isWakeAckSpeaking = false;
        this.disableBargeInActive = false;
        this.lastTtsEndAt = Date.now();
        if (wasWakeAck) {
          this.lastWakeAckAt = this.lastTtsEndAt;
        }
        this.lastProcessedTranscript = '';
        this.lastProcessedTime = 0;
        window.JarvisAndroid?.setTtsSpeakingState?.(false);
        this.onSpeechEnd?.();
        this.activeTtsCallbacks.onEnd?.();
        this.activeTtsCallbacks = {};
        if (this.wakeWordActiveUntil > 0) {
          const nextWindowMs = wasWakeAck ? 15000 : 6500;
          if (this.useNativeAndroidSpeech) {
            window.JarvisAndroid?.openNativeCommandWindow?.(nextWindowMs);
          }
          this.scheduleSilenceClose(nextWindowMs, !wasWakeAck);
        }
      }
    });
  }

  private emitCommandDeduped(rawText: string, wakeMatched: boolean) {
    const text = rawText.trim();
    if (!text) return;
    const now = Date.now();
    const norm = text.toLowerCase().replace(/\s+/g, ' ');
    const prevNorm = this.lastProcessedTranscript.toLowerCase().replace(/\s+/g, ' ');
    if (norm === prevNorm && now - this.lastProcessedTime < 950) {
      return;
    }
    this.lastProcessedTranscript = text;
    this.lastProcessedTime = now;
    clearTimeout(this.interimCommitTimer);
    clearTimeout(this.wakeAckTimer);
    this.onCommandHeard?.(text, wakeMatched);
  }

  public isBargeInStopPhrase(text: string): boolean {
    const trimmedRaw = stripWakeWordPrefixes(text.trim(), this.wakeWord) || text.trim();
    const clean = trimmedRaw.toLowerCase().replace(/[.,!?।]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    const words = clean.split(' ').filter(Boolean);

    if (words.length <= 4) {
      if (this.lastSpokenTextLower && this.lastSpokenTextLower.includes(clean) && words.length >= 2) {
        return false;
      }
      if (
        /^(?:(?:hey|ok|okay|yes|hi)\s+)?(?:jarvis\s+)?(?:stop(?:\s+please|\s+it|\s+now|\s+speaking|\s+talking)?|please\s+stop|shut\s*up|be\s+quiet|quiet|cancel|enough|stop\s+jarvis)$/i.test(clean) ||
        /^(?:(?:हे|ओके|यस|हाँ)\s+)?(?:जार्विस\s+)?(?:ruko|ruk\s*jao|bas|bas\s*karo|chup|band\s*karo|stop\s*karo)$/i.test(clean) ||
        /^(?:(?:हे|ओके|यस|हाँ)\s+)?(?:जार्विस\s+)?(?:स्टॉप|रुको|रुक\s*जाओ|बस|बस\s*करो|चुप|चुप\s*हो\s*जाओ|बंद\s*करो)(?:\s+प्लीज)?$/.test(trimmedRaw)
      ) {
        if (words.length === 1 && /^(?:stop|cancel|quiet|enough|bas)$/.test(clean) && this.lastSpokenTextLower) {
          const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (new RegExp(`\\b${escaped}\\b`, 'i').test(this.lastSpokenTextLower)) {
            return false;
          }
        }
        return true;
      }
      return false;
    }

    // When TTS leaks into partialResults before the user speaks ("...capital is delhi stop please")
    const tail2 = words.slice(-2).join(' ');
    const tail3 = words.slice(-3).join(' ');
    if (
      /^(?:stop\s+please|please\s+stop|stop\s+it|stop\s+now|stop\s+speaking|stop\s+talking|shut\s*up|be\s+quiet|jarvis\s+stop|ruk\s*jao|bas\s*karo|band\s*karo|stop\s*karo|रुक\s*जाओ|बस\s*करो|बंद\s*करो|स्टॉप\s*प्लीज|प्लीज\s*स्टॉप)$/i.test(tail2) ||
      /^(?:(?:hey|ok|yes)\s+jarvis\s+stop|jarvis\s+stop\s+please|please\s+stop\s+jarvis)$/i.test(tail3)
    ) {
      return true;
    }
    const lastWord = words[words.length - 1];
    if (/^(?:stop|ruko|chup|स्टॉप|रुको|चुप)$/i.test(lastWord)) {
      if (lastWord === 'stop' && this.lastSpokenTextLower && /\bstop\b/i.test(this.lastSpokenTextLower)) {
        return false;
      }
      return true;
    }
    return false;
  }

  private isIncompleteTrailingPhrase(text: string): boolean {
    const clean = text.trim().toLowerCase();
    if (!clean) return true;
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length <= 2 && /^(?:what|who|where|when|why|how|which|tell|send|call|open|play|search|my|your|set|turn|enable|find|explain|define|क्या|कौन|कहाँ|कब|क्यों|कैसे|मेरा|मेरी|भेजो|खोलो|सर्च)$/i.test(words[0])) {
      return true;
    }
    const lastWord = words[words.length - 1] || '';
    return /^(?:is|are|was|were|am|the|a|an|my|your|our|their|his|her|to|for|from|with|on|in|inside|at|of|about|that|ki|ko|ka|ke|se|me|mein|pe|par|and|or|aur|saying|है|हैं|का|की|के|को|से|में|पर|पे|कि|और)$/.test(
      lastWord
    );
  }

  private normalizeForEcho(text: string): string {
    return String(text || '')
      .toLowerCase()
      .replace(/[.,!?।'"`~:;()-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private stripEchoedWakeAckPrefix(text: string): string {
    const clean = text.trim();
    const recentAck = this.isWakeAckSpeaking || (this.lastWakeAckAt > 0 && Date.now() - this.lastWakeAckAt < 2600);
    if (!recentAck) return clean;
    // Strip echoed "Yes sir, yes sir..." emitted by phone speaker right as wake ack finishes
    const stripped = clean
      .replace(/^(?:(?:yes[\s,]*sir|ji[\s,]*sir|ok[\s,]*sir|हाँ[\s,]*सर|जी[\s,]*सर)[\s,!.?-]*)+/i, '')
      .trim();
    return stripped;
  }

  private isTtsEchoOrAckPhrase(candidate: string): boolean {
    const normCand = this.normalizeForEcho(candidate);
    if (!normCand || normCand.length < 2) return true;
    // Repeated wake acks ("yes sir yes sir", "ji sir ji sir", "sir") are speaker echo
    if (/^(?:yes\s*sir|ji\s*sir|ok\s*sir|haan\s*sir|sir|जी\s*सर|हाँ\s*सर)(?:\s+(?:yes\s*sir|ji\s*sir|ok\s*sir|haan\s*sir|sir|जी\s*सर|हाँ\s*सर))*$/i.test(normCand)) {
      return true;
    }
    const normSpoken = this.normalizeForEcho(this.lastSpokenTextLower);
    if (!normSpoken) return false;
    if (normSpoken.includes(normCand)) return true;

    const candWords = normCand.split(' ').filter((w) => w.length >= 2);
    if (candWords.length === 0) return true;
    const spokenSet = new Set(normSpoken.split(' ').filter((w) => w.length >= 2));
    let matched = 0;
    for (const w of candWords) {
      if (spokenSet.has(w)) matched++;
    }
    if (matched / candWords.length >= 0.6 && (this.isSpeaking || Date.now() - this.lastTtsEndAt < 1550)) {
      return true;
    }
    return false;
  }

  private computeInterimCommitWaitMs(strippedText: string): number {
    const clean = strippedText.trim().toLowerCase();
    const words = clean.split(/\s+/).filter(Boolean);
    if (this.isIncompleteTrailingPhrase(clean)) {
      return 2100;
    }
    if (/^(?:hey\s+|ok\s+|okay\s+)?(?:jarvis\s+)?(?:play|baja|bajao|chalao|lagao|sunao)(?:\s+(?:a|the|song|songs|gaana|gana|music))?$/i.test(clean)) {
      return 2100;
    }
    // Keep simple 1-shot device actions snappy without cutting off pauses in songs/questions
    if (
      words.length <= 3 &&
      !/\b(play|song|gaana|gana|music|chalao|bajao|sunao|comment|call|search|find|youtube|instagram|spotify|google|explain|define|inside|send|whatsapp|message|naha|busy|what|who|how|why|when|where|tell|batao|kya|kaise|kyun|kaun|kahan)\b|सर्च|भेजो|इंस्टाग्राम|यूट्यूब|गाना|सॉन्ग|कमेंट|बताओ/i.test(
        clean
      )
    ) {
      return 900;
    }
    return 1650;
  }

  private isOverheardChatterFragment(text: string): boolean {
    const norm = this.normalizeForEcho(text);
    if (!norm) return true;
    const words = norm.split(' ').filter(Boolean);
    // Reject truncated TV/background snippets like "is the movie", "was a song", "in the room" (no wake word, no command verb)
    if (
      words.length <= 4 &&
      /^(?:is|are|was|were|am|it|this|that|there|here)\s+(?:the|a|an|my|this|that)\s+[a-z]{2,14}(?:\s+[a-z]{2,12})?$/i.test(norm) &&
      !/[?？]$/.test(text.trim())
    ) {
      return true;
    }
    if (
      words.length <= 3 &&
      /^(?:and|or|but|so|to|for|of|in|on|at|with|from|the|a|an|aur|ki|ka|ke|ko|me|mein|se|hai|hain)\b/i.test(words[0])
    ) {
      return true;
    }
    return false;
  }

  private isIntentionalFollowUpCommand(text: string): boolean {
    const clean = text.trim();
    const lower = this.normalizeForEcho(clean);
    if (lower.length < 2) return false;

    // Ignore obvious passive chatter / filler / overheard fragments during follow-up windows
    if (
      /^(?:haan?|hm+|hmm+|acha+|accha|theek\s+hai|thik\s+hai|ok(?:ay)?(?:\s+(?:bhai|bro|yaar))?|wait(?:\s+a\s+sec(?:ond)?)?|ek\s+minute|ruk\s*(?:ja|bhai)?|bhai|bro|yaar|hello\s+bhai|kya\s+kar\s+raha|kuch\s+nahi|nothing|never\s+mind|no\s+thanks|chhod|jane\s+do|बात\s+कर|ठीक\s+है|अच्छा|रुको\s+भाई|कुछ\s+नहीं)[.!?\s]*$/i.test(
        lower
      )
    ) {
      return false;
    }

    if (this.isOverheardChatterFragment(clean)) {
      return false;
    }

    if (this.isBargeInStopPhrase(clean)) return true;

    return !this.isNoiseOrTtsEcho(clean);
  }

  private isNoiseOrTtsEcho(candidate: string): boolean {
    const norm = this.normalizeForEcho(candidate);
    if (!norm || norm.length < 2) return true;
    if (
      /^(?:hai|hain|h|han|haan|hm+|hmm+|uh+|um+|yeh|ye|matlab|kya|movie hai|song hai|sir|ok|okay|yes|no|the|is|are|a|an|है|हैं|हाँ|यह|वो)$/i.test(
        norm
      )
    ) {
      return true;
    }
    if (this.isTtsEchoOrAckPhrase(candidate) && !this.isBargeInStopPhrase(candidate) && !this.matchesStrictWakePhrase(candidate)) {
      return true;
    }
    return false;
  }

  private processRecognizedText(finalTranscript: string, interimTranscript: string) {
    const rawCandidate = (finalTranscript || interimTranscript).trim();
    if (!rawCandidate || rawCandidate.length < 2) return;

    const strippedAckFinal = finalTranscript ? this.stripEchoedWakeAckPrefix(finalTranscript) : '';
    const strippedAckInterim = interimTranscript ? this.stripEchoedWakeAckPrefix(interimTranscript) : '';
    const candidate = (strippedAckFinal || strippedAckInterim).trim();
    if (!candidate || candidate.length < 2) return;
    if (this.isNoiseOrTtsEcho(candidate)) return;

    const effectiveFinal = strippedAckFinal;
    const effectiveInterim = strippedAckInterim;
    const hasStrictWakeWord = this.matchesStrictWakePhrase(candidate);

    if (hasStrictWakeWord) {
      if (effectiveFinal) {
        const strippedFinal = this.stripWakePrefix(effectiveFinal);
        this.scheduleSilenceClose(strippedFinal ? 9000 : 15000, false);
        const now = Date.now();
        if (!this.isBargeInStopPhrase(strippedFinal) && now - this.lastWakeGlowTime > 800) {
          this.lastWakeGlowTime = now;
          this.onWakeWordTriggered?.();
        }
        this.emitCommandDeduped(effectiveFinal, true);
        return;
      }

      // Confirm stabilized interim wake phrase before glowing or firing audio chimes (prevents sudden phantom glows)
      const stripped = this.stripWakePrefix(effectiveInterim);
      clearTimeout(this.interimCommitTimer);
      clearTimeout(this.wakeAckTimer);
      if (!stripped) {
        this.wakeAckTimer = setTimeout(() => {
          if (!this.isSpeaking) {
            this.scheduleSilenceClose(15000, false);
            const now = Date.now();
            if (now - this.lastWakeGlowTime > 800) {
              this.lastWakeGlowTime = now;
              this.onWakeWordTriggered?.();
            }
            this.emitCommandDeduped(effectiveInterim, true);
          }
        }, 130);
      } else {
        const waitMs = this.isBargeInStopPhrase(stripped)
          ? 90
          : this.computeInterimCommitWaitMs(stripped);
        this.interimCommitTimer = setTimeout(() => {
          if (!this.isSpeaking || this.isWakeAckSpeaking) {
            if (this.isBargeInStopPhrase(stripped)) {
              this.emitCommandDeduped(effectiveInterim, true);
              return;
            }
            this.scheduleSilenceClose(9000, false);
            const now = Date.now();
            if (now - this.lastWakeGlowTime > 800) {
              this.lastWakeGlowTime = now;
              this.onWakeWordTriggered?.();
            }
            this.emitCommandDeduped(effectiveInterim, true);
          }
        }, waitMs);
      }
    } else if (this.isCommandWindowOpen()) {
      if (this.isOverheardChatterFragment(candidate)) {
        return;
      }
      if (this.isPostAnswerFollowUp && !this.isIntentionalFollowUpCommand(candidate)) {
        return;
      }
      if (effectiveInterim && !effectiveFinal) {
        this.scheduleSilenceClose(this.isPostAnswerFollowUp ? 6500 : 10000, this.isPostAnswerFollowUp);
        clearTimeout(this.interimCommitTimer);
        if (effectiveInterim.trim().length >= 3) {
          const waitMs = this.isBargeInStopPhrase(effectiveInterim)
            ? 90
            : this.computeInterimCommitWaitMs(effectiveInterim);
          this.interimCommitTimer = setTimeout(() => {
            if ((!this.isSpeaking || this.isWakeAckSpeaking) && this.isCommandWindowOpen()) {
              this.emitCommandDeduped(effectiveInterim, false);
            }
          }, waitMs);
        }
        return;
      }

      if (effectiveFinal) {
        this.scheduleSilenceClose(this.isPostAnswerFollowUp ? 6500 : 10000, this.isPostAnswerFollowUp);
        this.emitCommandDeduped(effectiveFinal, false);
      }
    }
  }

  private ensureRecognitionRestart(delayMs: number = 30, attempt: number = 0) {
    clearTimeout(this.restartTimer);
    if (!this.isListeningDesired || !this.autoRestart || this.isSpeaking || this.useNativeAndroidSpeech || this.externalMicPaused) {
      return;
    }

    this.restartTimer = setTimeout(() => {
      if (!this.isListeningDesired || this.isEngineRunning || this.isSpeaking || this.useNativeAndroidSpeech || this.externalMicPaused) {
        return;
      }

      if (attempt >= 2 || !this.recognition) {
        try {
          this.recognition?.abort?.();
        } catch {}
        this.recognition = null;
        this.initRecognition();
      }

      if (!this.recognition) return;

      try {
        this.recognition.lang = this.recognitionLang || 'en-IN';
        this.recognition.start();
        this.isEngineRunning = true;
      } catch {
        this.isEngineRunning = false;
        const nextDelay = Math.min(2000, 220 * Math.min(8, attempt + 1));
        this.ensureRecognitionRestart(nextDelay, attempt + 1);
      }
    }, delayMs);
  }

  private startWatchdog() {
    clearInterval(this.watchdogTimer);
    const intervalMs = this.useNativeAndroidSpeech ? 3800 : 1200;
    this.watchdogTimer = setInterval(() => {
      if (!this.isListeningDesired || !this.autoRestart || this.isSpeaking || this.externalMicPaused) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        // When app is backgrounded, JarvisBackgroundService manages cool standby independently
        return;
      }
      if (!this.useNativeAndroidSpeech && !this.isEngineRunning) {
        this.ensureRecognitionRestart(100, 0);
      }
    }, intervalMs);
  }

  public pauseForExternalMic() {
    this.externalMicPaused = true;
    clearTimeout(this.restartTimer);
    if (!this.useNativeAndroidSpeech && this.recognition && this.isEngineRunning) {
      try {
        this.recognition.abort();
      } catch {}
      this.isEngineRunning = false;
    }
  }

  public resumeAfterExternalMic() {
    this.externalMicPaused = false;
    if (this.isListeningDesired && !this.isSpeaking) {
      this.ensureStandbyActive();
    }
  }

  public ensureStandbyActive() {
    if (!this.isListeningDesired) {
      this.startListening(true);
      return;
    }
    if (this.isSpeaking || this.externalMicPaused) return;
    if (this.useNativeAndroidSpeech) {
      const now = Date.now();
      if (!this.isEngineRunning && now - this.lastNativeStartKickAt > 2500) {
        this.lastNativeStartKickAt = now;
        window.JarvisAndroid?.startNativeListening?.();
      }
    } else if (!this.isEngineRunning) {
      this.ensureRecognitionRestart(120, 0);
    }
  }

  private initRecognition() {
    if (typeof window === 'undefined') return;

    const win = window as IWindow;
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    // Prefer native Android SpeechRecognizer when running inside Capacitor APK or if Web Speech API is absent
    if (win && (window as any).JarvisAndroid && (!SpeechRec || /Android/i.test(navigator.userAgent))) {
      this.useNativeAndroidSpeech = true;
      return;
    }

    if (!SpeechRec) {
      console.warn('SpeechRecognition API not supported in this browser.');
      return;
    }

    try {
      this.recognition = new SpeechRec();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.maxAlternatives = 5;
      this.recognition.lang = this.recognitionLang || 'en-IN';

      this.recognition.onstart = () => {
        this.isEngineRunning = true;
        this.emitListeningState(true, true);
      };

      this.recognition.onend = () => {
        this.isEngineRunning = false;

        if (this.isListeningDesired && this.autoRestart && !this.isSpeaking && !this.externalMicPaused) {
          this.ensureRecognitionRestart(this.isCommandWindowOpen() ? 60 : 120, 0);
        } else if (!this.isListeningDesired) {
          this.emitListeningState(false, true);
        }
      };

      this.recognition.onerror = (event: any) => {
        this.isEngineRunning = false;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.autoRestart = false;
          this.isListeningDesired = false;
          clearTimeout(this.restartTimer);
          this.emitListeningState(false, true);
          return;
        }
        if (this.isListeningDesired && this.autoRestart && !this.isSpeaking && !this.externalMicPaused) {
          const calmDelay = (event.error === 'no-speech' || event.error === 'aborted') && !this.isCommandWindowOpen() ? 180 : 90;
          this.ensureRecognitionRestart(calmDelay, 0);
        }
        if (event.error !== 'no-speech' && event.error !== 'aborted') {
          console.warn('Speech recognition notice:', event.error);
        }
      };

      this.recognition.onresult = (event: any) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i];
          const alts: string[] = [];
          for (let a = 0; a < item.length; a++) {
            if (item[a]?.transcript) alts.push(item[a].transcript);
          }
          const best = this.pickBestTranscriptFromAlternatives(alts);
          if (item.isFinal) {
            finalTranscript += best;
          } else {
            interimTranscript += best;
          }
        }

        if (this.isSpeaking) {
          if (this.disableBargeInActive) {
            return;
          }
          const combined = (finalTranscript || interimTranscript).trim();
          if (combined) {
            if (this.isBargeInStopPhrase(combined)) {
              this.stopSpeaking();
              return;
            }
            const isTtsEcho = this.isTtsEchoOrAckPhrase(combined);
            if (this.isWakeAckSpeaking) {
              if (!isTtsEcho && (this.matchesStrictWakePhrase(combined) || (Boolean(finalTranscript) && this.normalizeForEcho(combined).split(' ').length >= 2))) {
                this.stopSpeaking();
                this.processRecognizedText(finalTranscript, interimTranscript);
              }
              return;
            }
            if (!isTtsEcho && this.matchesStrictWakePhrase(combined)) {
              this.stopSpeaking();
              this.processRecognizedText(finalTranscript, interimTranscript);
            }
          }
          return;
        }

        this.processRecognizedText(finalTranscript, interimTranscript);
      };
    } catch (e) {
      console.error('Error creating SpeechRecognition instance:', e);
    }
  }

  public setCallbacks({
    onWakeWordTriggered,
    onCommandHeard,
    onCommandWindowClosed,
    onListeningStateChanged,
    onSpeechStart,
    onSpeechEnd,
    onBargeStop,
  }: {
    onWakeWordTriggered?: () => void;
    onCommandHeard?: (command: string, wakeWordMatched: boolean) => void;
    onCommandWindowClosed?: () => void;
    onListeningStateChanged?: (listening: boolean) => void;
    onSpeechStart?: () => void;
    onSpeechEnd?: () => void;
    onBargeStop?: () => void;
  }) {
    this.onWakeWordTriggered = onWakeWordTriggered;
    this.onCommandHeard = onCommandHeard;
    this.onCommandWindowClosed = onCommandWindowClosed;
    this.onListeningStateChanged = onListeningStateChanged;
    this.onSpeechStart = onSpeechStart;
    this.onSpeechEnd = onSpeechEnd;
    this.onBargeStop = onBargeStop;
  }

  public setWakeWord(word: string) {
    this.wakeWord = word.trim() || 'jarvis';
  }

  public setRecognitionLanguage(langCode: string) {
    if (langCode) {
      const normalized = langCode.toLowerCase() === 'en-us' ? 'en-IN' : langCode;
      this.recognitionLang = normalized;
    }
    if (this.recognition && this.recognitionLang) {
      try {
        this.recognition.lang = this.recognitionLang;
      } catch {}
    }
  }

  public startListening(continuous: boolean = true) {
    if (typeof window !== 'undefined' && window.JarvisAndroid?.startNativeListening && this.useNativeAndroidSpeech) {
      this.lastNativeStartKickAt = Date.now();
      const started = window.JarvisAndroid.startNativeListening();
      if (started) {
        this.autoRestart = continuous;
        this.isListeningDesired = true;
        this.startWatchdog();
        this.emitListeningState(true, true);
        return true;
      }
      this.autoRestart = false;
      this.isListeningDesired = false;
      this.emitListeningState(false, true);
      return false;
    }

    if (!this.recognition) {
      this.initRecognition();
    }
    if (!this.recognition) {
      this.autoRestart = false;
      this.isListeningDesired = false;
      this.emitListeningState(false, true);
      return false;
    }

    this.autoRestart = continuous;
    this.isListeningDesired = true;
    this.externalMicPaused = false;
    this.startWatchdog();
    this.emitListeningState(true, true);

    if (!this.isEngineRunning && !this.isSpeaking) {
      clearTimeout(this.restartTimer);
      try {
        // Call start() synchronously so browsers treat manual mic clicks as user-activated
        this.recognition.lang = this.recognitionLang || 'en-IN';
        this.recognition.start();
        this.isEngineRunning = true;
      } catch {
        this.isEngineRunning = false;
        this.ensureRecognitionRestart(160, 0);
      }
    }
    return true;
  }

  public stopListening() {
    this.autoRestart = false;
    this.isListeningDesired = false;
    clearTimeout(this.restartTimer);
    clearInterval(this.watchdogTimer);
    clearTimeout(this.silenceTimer);
    clearTimeout(this.listeningStateDebounceTimer);
    this.wakeWordActiveUntil = 0;
    this.lastProcessedTranscript = '';

    if (typeof window !== 'undefined' && window.JarvisAndroid?.stopNativeListening && this.useNativeAndroidSpeech) {
      window.JarvisAndroid.stopNativeListening();
    }

    if (this.recognition && this.isEngineRunning) {
      try {
        this.recognition.stop();
      } catch {}
    }
    this.isEngineRunning = false;
    this.emitListeningState(false, true);
  }

  public getIsListening(): boolean {
    return this.isListeningDesired;
  }

  public static getAvailableVoices(): Promise<VoiceOption[]> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve([]);
        return;
      }

      const fetchVoices = () => {
        const rawVoices = window.speechSynthesis.getVoices();
        const formatted: VoiceOption[] = rawVoices.map((v) => ({
          name: v.name,
          lang: v.lang,
          isHindi: v.lang.toLowerCase().startsWith('hi') || v.lang.toLowerCase().includes('in'),
          voice: v,
        }));
        resolve(formatted);
      };

      const initial = window.speechSynthesis.getVoices();
      if (initial.length > 0) {
        fetchVoices();
      } else {
        window.speechSynthesis.onvoiceschanged = () => {
          fetchVoices();
        };
      }
    });
  }

  private splitSpeechIntoChunks(text: string, maxLen: number = 155): string[] {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (clean.length <= maxLen) return [clean];

    const sentences = clean
      .split(/(?<=[.!?।])\s+|\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    for (const sentence of sentences) {
      if (sentence.length <= maxLen) {
        chunks.push(sentence);
        continue;
      }
      const clauses = sentence
        .split(/(?<=[,;:])\s+/)
        .map((c) => c.trim())
        .filter(Boolean);

      for (const clause of clauses) {
        if (clause.length <= maxLen) {
          chunks.push(clause);
          continue;
        }
        const words = clause.split(' ');
        let current = '';
        for (const w of words) {
          const candidate = current ? `${current} ${w}` : w;
          if (candidate.length > maxLen && current) {
            chunks.push(current);
            current = w;
          } else {
            current = candidate;
          }
        }
        if (current) chunks.push(current);
      }
    }

    return chunks.length > 0 ? chunks : [clean];
  }

  private sanitizeTextForSpeech(raw: string): string {
    return String(raw || '')
      .replace(/https?:\/\/(?:www\.)?([^\s/]+)[^\s]*/gi, '$1')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/^\s*[-*•#]+\s+/gm, '')
      .replace(/\s*(?:\/\/|\||→|➜)\s*/g, ', ')
      .replace(/[*#_~`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  public speakText(
    text: string,
    options: {
      langCode?: string;
      rate?: number;
      pitch?: number;
      preferredVoiceName?: string;
      disableBargeIn?: boolean;
      onStart?: () => void;
      onEnd?: () => void;
    } = {}
  ): void {
    if (typeof window === 'undefined') return;
    if (!text || !text.trim()) return;

    const cleanText = this.sanitizeTextForSpeech(text) || text.trim();
    const sessionId = ++this.ttsSessionId;
    clearTimeout(this.speechFallbackTimer);
    clearTimeout(this.webTtsQueueTimer);
    clearInterval(this.webTtsKeepAliveTimer);

    const langCode = options.langCode || 'en-IN';
    const langPrefix = langCode.split('-')[0].toLowerCase();
    const rate = options.rate ?? 0.98;
    const pitch = options.pitch ?? 1.02;
    const isWakeAck = /^(?:yes[\s,]*sir!?|जी\s*सर!?)$/i.test(cleanText);
    const disableBargeIn = Boolean(options.disableBargeIn);

    this.lastSpokenTextLower = cleanText.toLowerCase();
    this.isWakeAckSpeaking = isWakeAck;
    this.disableBargeInActive = disableBargeIn;

    // Use native Android TTS when running inside APK
    if (
      window.JarvisAndroid?.speakNativeTextWithOptions ||
      window.JarvisAndroid?.speakNativeText ||
      window.JarvisAndroid?.speakNativeHindi
    ) {
      try {
        this.isSpeaking = true;
        window.JarvisAndroid?.setTtsSpeakingState?.(true);
        this.onSpeechStart?.();
        options.onStart?.();
        this.activeTtsCallbacks = { onEnd: options.onEnd };

        const allowBargeIn = !disableBargeIn && !isWakeAck && cleanText.length >= 8;
        const spoken = window.JarvisAndroid.speakNativeTextWithOptions
          ? window.JarvisAndroid.speakNativeTextWithOptions(cleanText, langCode, rate, pitch, allowBargeIn)
          : window.JarvisAndroid.speakNativeText
          ? window.JarvisAndroid.speakNativeText(cleanText, langCode, rate, pitch)
          : window.JarvisAndroid.speakNativeHindi(cleanText, rate, pitch);

        if (spoken) {
          const estimatedMs = Math.max(
            6000,
            Math.min(240000, Math.round((cleanText.length * 125) / Math.max(0.6, rate)) + 4500)
          );
          this.speechFallbackTimer = setTimeout(() => {
            if (sessionId !== this.ttsSessionId) return;
            if (this.isSpeaking) {
              this.isSpeaking = false;
              this.isWakeAckSpeaking = false;
              this.disableBargeInActive = false;
              this.lastProcessedTranscript = '';
              this.lastProcessedTime = 0;
              window.JarvisAndroid?.setTtsSpeakingState?.(false);
              this.onSpeechEnd?.();
              this.activeTtsCallbacks.onEnd?.();
              this.activeTtsCallbacks = {};
              if (this.isListeningDesired && this.useNativeAndroidSpeech && !this.isEngineRunning) {
                window.JarvisAndroid?.startNativeListening?.();
              }
            }
          }, estimatedMs);
          return;
        }
      } catch {
        this.isWakeAckSpeaking = false;
        this.disableBargeInActive = false;
        window.JarvisAndroid?.setTtsSpeakingState?.(false);
        // Fallback to Web speechSynthesis below
      }
    }

    if (!('speechSynthesis' in window)) {
      this.isSpeaking = false;
      this.disableBargeInActive = false;
      options.onEnd?.();
      return;
    }

    const hadMicRunning = !this.useNativeAndroidSpeech && this.recognition && this.isEngineRunning;
    // Pause browser SpeechRecognition cleanly while TTS speaks so Android/Chrome releases mic focus cleanly
    if (hadMicRunning) {
      try {
        this.recognition.abort();
      } catch {}
      this.isEngineRunning = false;
    }
    clearTimeout(this.restartTimer);

    const wasSynthBusy =
      window.speechSynthesis.speaking ||
      window.speechSynthesis.pending;
    if (wasSynthBusy) {
      try {
        window.speechSynthesis.pause();
        window.speechSynthesis.cancel();
      } catch {}
    }

    // Clean up any previous cloud audio clip
    try {
      this.activeCloudAudioAbort?.abort();
      this.activeCloudAudioAbort = null;
      if (this.activeCloudAudio) {
        this.activeCloudAudio.pause();
        this.activeCloudAudio.src = '';
        this.activeCloudAudio = null;
      }
    } catch {}

    this.isSpeaking = true;
    this.onSpeechStart?.();
    options.onStart?.();

    // Try sweet, calm Gemini 3.8 Flash Lite neural voice for browser preview (skips tiny wake acks for 0ms speed)
    if (!isWakeAck && !this.useNativeAndroidSpeech && cleanText.length <= 280 && typeof fetch === 'function') {
      const controller = new AbortController();
      this.activeCloudAudioAbort = controller;
      const abortTimer = setTimeout(() => controller.abort(), 4500);
      fetch('/api/jarvis/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanText,
          language: langCode,
          voice: 'Zephyr',
        }),
      })
        .then(async (res) => {
          clearTimeout(abortTimer);
          if (!res.ok || sessionId !== this.ttsSessionId || !this.isSpeaking) {
            throw new Error('tts_skip');
          }
          const data = await res.json();
          if (!data?.audioBase64 || sessionId !== this.ttsSessionId || !this.isSpeaking) {
            throw new Error('tts_empty');
          }
          const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
          audio.playbackRate = Math.max(0.88, Math.min(1.15, rate));
          this.activeCloudAudio = audio;
          const finishCloud = () => {
            if (sessionId !== this.ttsSessionId) return;
            this.activeCloudAudio = null;
            this.activeCloudAudioAbort = null;
            this.isSpeaking = false;
            this.isWakeAckSpeaking = false;
            this.disableBargeInActive = false;
            this.lastTtsEndAt = Date.now();
            this.lastProcessedTranscript = '';
            this.lastProcessedTime = 0;
            this.onSpeechEnd?.();
            options.onEnd?.();
            if (this.wakeWordActiveUntil > 0) {
              this.scheduleSilenceClose(6500, true);
            }
            if (this.isListeningDesired && !this.useNativeAndroidSpeech && !this.externalMicPaused) {
              this.ensureRecognitionRestart(80, 0);
            }
          };
          audio.onended = finishCloud;
          audio.onerror = () => {
            if (sessionId !== this.ttsSessionId) return;
            this.activeCloudAudio = null;
            speakFallbackSynth();
          };
          await audio.play();
        })
        .catch(() => {
          clearTimeout(abortTimer);
          if (sessionId !== this.ttsSessionId || !this.isSpeaking) return;
          speakFallbackSynth();
        });

      const speakFallbackSynth = () => {
        if (sessionId !== this.ttsSessionId || !this.isSpeaking) return;
        this.speakWithBrowserSynthesis(cleanText, sessionId, langCode, langPrefix, rate, pitch, options, hadMicRunning, wasSynthBusy);
      };
      return;
    }

    this.speakWithBrowserSynthesis(cleanText, sessionId, langCode, langPrefix, rate, pitch, options, hadMicRunning, wasSynthBusy);
  }

  private speakWithBrowserSynthesis(
    cleanText: string,
    sessionId: number,
    langCode: string,
    langPrefix: string,
    rate: number,
    pitch: number,
    options: { preferredVoiceName?: string; onEnd?: () => void },
    _hadMicRunning: boolean,
    wasSynthBusy: boolean
  ): void {

    const voices = window.speechSynthesis.getVoices();
    let selectedVoice: SpeechSynthesisVoice | undefined;

    if (options.preferredVoiceName) {
      const pref = voices.find((v) => v.name === options.preferredVoiceName);
      if (pref && pref.lang.toLowerCase().startsWith(langPrefix)) {
        selectedVoice = pref;
      }
    }

    if (!selectedVoice) {
      const scoreVoice = (v: SpeechSynthesisVoice): number => {
        const vLang = (v.lang || '').toLowerCase();
        const targetLang = langCode.toLowerCase();
        let score = 0;
        if (vLang === targetLang) score += 130;
        else if (vLang.startsWith(langPrefix)) score += 85;
        else if (langPrefix === 'hi' && vLang === 'en-in') score += 45;
        else if (langPrefix === 'en' && vLang === 'en-in') score += 110;
        else return -1;

        const name = v.name || '';
        if (/(?:Neural|Natural|WaveNet|Studio|Enhanced|Premium|HD|Online)/i.test(name)) score += 105;
        if (/(?:Microsoft (?:Neerja|Swara|Madhur|Prabhat|Aria|Guy|Ryan|Libby)|Google हिन्दी|Google English|Google UK English|Rishi|Veena|Samantha|Daniel)/i.test(name)) score += 75;
        if (/(?:Google)/i.test(name)) score += 30;
        if (/(?:espeak|compact|robot|festival)/i.test(name)) score -= 80;
        if (!v.localService) score += 14;
        return score;
      };

      let bestScore = -1;
      for (const v of voices) {
        const s = scoreVoice(v);
        if (s > bestScore) {
          bestScore = s;
          selectedVoice = v;
        }
      }
    }

    const chunks = this.splitSpeechIntoChunks(cleanText, 230);
    let finished = false;

    const finishSpeaking = () => {
      if (finished || sessionId !== this.ttsSessionId) return;
      finished = true;
      clearTimeout(this.speechFallbackTimer);
      clearTimeout(this.webTtsQueueTimer);
      clearInterval(this.webTtsKeepAliveTimer);
      const wasWakeAck = this.isWakeAckSpeaking;
      this.isSpeaking = false;
      this.isWakeAckSpeaking = false;
      this.disableBargeInActive = false;
      this.lastTtsEndAt = Date.now();
      if (wasWakeAck) {
        this.lastWakeAckAt = this.lastTtsEndAt;
      }
      this.lastProcessedTranscript = '';
      this.lastProcessedTime = 0;
      this.onSpeechEnd?.();
      options.onEnd?.();

      if (this.wakeWordActiveUntil > 0) {
        const nextWindowMs = wasWakeAck ? 15000 : 6500;
        this.scheduleSilenceClose(nextWindowMs, !wasWakeAck);
      }

      if (this.isListeningDesired && !this.useNativeAndroidSpeech && !this.externalMicPaused) {
        this.ensureRecognitionRestart(80, 0);
      }
    };

    const speakChunk = (chunkIndex: number) => {
      if (finished || sessionId !== this.ttsSessionId || !this.isSpeaking) return;
      if (chunkIndex >= chunks.length) {
        finishSpeaking();
        return;
      }

      const chunkText = chunks[chunkIndex];
      const utterance = new SpeechSynthesisUtterance(chunkText);
      utterance.lang = langCode;
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = 1.0;
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }

      let chunkSettled = false;
      const chunkStartedAt = Date.now();
      const advanceOrFinish = () => {
        if (chunkSettled || finished || sessionId !== this.ttsSessionId) return;
        chunkSettled = true;
        clearTimeout(this.speechFallbackTimer);
        if (chunkIndex + 1 < chunks.length) {
          speakChunk(chunkIndex + 1);
        } else {
          finishSpeaking();
        }
      };

      utterance.onend = advanceOrFinish;
      utterance.onerror = (e: any) => {
        if (sessionId !== this.ttsSessionId || finished) return;
        const errCode = String(e?.error || '').toLowerCase();
        if (errCode === 'not-allowed') {
          finishSpeaking();
          return;
        }
        if ((errCode === 'canceled' || errCode === 'interrupted') && Date.now() - chunkStartedAt < 450) {
          finishSpeaking();
          return;
        }
        if (errCode === 'canceled' || errCode === 'interrupted') {
          finishSpeaking();
          return;
        }
        console.warn('Speech synthesis utterance error:', e);
        advanceOrFinish();
      };

      const chunkTimeoutMs = Math.max(
        14000,
        Math.min(75000, Math.round((chunkText.length * 195) / Math.max(0.55, rate)) + 6500)
      );
      clearTimeout(this.speechFallbackTimer);
      this.speechFallbackTimer = setTimeout(advanceOrFinish, chunkTimeoutMs);

      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.warn('Speech synthesis speak failed:', err);
        finishSpeaking();
      }
    };

    // Keep Chrome speechSynthesis alive during long spoken responses
    this.webTtsKeepAliveTimer = setInterval(() => {
      if (sessionId !== this.ttsSessionId || !this.isSpeaking || finished) {
        clearInterval(this.webTtsKeepAliveTimer);
        return;
      }
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {}
    }, 3000);

    if (wasSynthBusy) {
      this.webTtsQueueTimer = setTimeout(() => {
        if (sessionId !== this.ttsSessionId || finished || !this.isSpeaking) return;
        speakChunk(0);
      }, 65);
    } else {
      // Speak synchronously so Chrome/Android treats tapping Listen as a direct user gesture
      speakChunk(0);
    }
  }

  public speakHindi(
    text: string,
    options: {
      langCode?: string;
      rate?: number;
      pitch?: number;
      preferredVoiceName?: string;
      disableBargeIn?: boolean;
      onStart?: () => void;
      onEnd?: () => void;
    } = {}
  ): void {
    this.speakText(text, options);
  }

  public stopSpeaking(skipNativeCall: boolean = false) {
    this.ttsSessionId++;
    try {
      clearTimeout(this.speechFallbackTimer);
      clearTimeout(this.webTtsQueueTimer);
      clearInterval(this.webTtsKeepAliveTimer);
      clearTimeout(this.interimCommitTimer);
      clearTimeout(this.wakeAckTimer);
      try {
        this.activeCloudAudioAbort?.abort();
        this.activeCloudAudioAbort = null;
        if (this.activeCloudAudio) {
          this.activeCloudAudio.pause();
          this.activeCloudAudio.src = '';
          this.activeCloudAudio = null;
        }
      } catch {}
      if (!skipNativeCall && typeof window !== 'undefined' && window.JarvisAndroid?.stopNativeSpeaking) {
        window.JarvisAndroid.stopNativeSpeaking();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.pause();
        window.speechSynthesis.cancel();
      }
    } catch {}
    this.isSpeaking = false;
    this.isWakeAckSpeaking = false;
    this.disableBargeInActive = false;
    this.lastTtsEndAt = Date.now();
    this.activeTtsCallbacks = {};
    this.onSpeechEnd?.();
    if (this.isListeningDesired && !this.useNativeAndroidSpeech && !this.externalMicPaused) {
      this.ensureRecognitionRestart(160, 0);
    }
  }

  public isCurrentlySpeaking(): boolean {
    return this.isSpeaking;
  }
}

export const jarvisSpeech = new JarvisSpeechEngine();
