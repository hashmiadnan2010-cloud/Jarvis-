// Speech Recognition & Speech Synthesis Utility for Jarvis (Web + Android Native Bridge)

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
  private isPostAnswerFollowUp: boolean = false;
  private activeTtsCallbacks: { onEnd?: () => void } = {};

  constructor() {
    this.initRecognition();
    this.initNativeAndroidListeners();
  }

  private scheduleSilenceClose(durationMs: number = 10000, followUpMode: boolean = false) {
    clearTimeout(this.silenceTimer);
    this.isPostAnswerFollowUp = followUpMode;
    this.wakeWordActiveUntil = Date.now() + durationMs;
    this.silenceTimer = setTimeout(() => {
      if (this.isSpeaking) {
        this.scheduleSilenceClose(3500, this.isPostAnswerFollowUp);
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
    }, durationMs + 50);
  }

  public openCommandWindow(durationMs: number = 10000) {
    this.lastProcessedTranscript = '';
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

  private matchesDirectAppCommandWake(text: string): boolean {
    const lower = text.toLowerCase().trim();
    const hasAppWake =
      /\b(?:hey|hay|he|ey|a|ok|okay|yes|hi|hello|yo|ha|haan|listen)[,\s]+(?:youtube|yt|google|spotify|instagram|insta)\b/i.test(lower) ||
      /(?:हे|ऐ|ओ|ओके|यस|हाँ|हां|सुनो)[,\s]+(?:youtube|यूट्यूब|google|गूगल|spotify|स्पॉटिफाई|instagram|इंस्टाग्राम|इंस्टा)/i.test(text);
    if (!hasAppWake) return false;
    return /\b(?:search|find|watch|play|open|show|karo|chalao|kholo|dikhao|dhundo|khojo)\b|सर्च|खोजो|ढूंढो|चलाओ|दिखाओ|खोलो|करो/i.test(
      text
    );
  }

  private getNormalizedWakeBase(): string {
    const rawWake = (this.wakeWord || 'jarvis').trim().toLowerCase();
    return rawWake.replace(/^(hey|hay|he|ey|ok|okay|yes|hi|hello|yo|ha|haan|listen)[,\s]+/i, '').trim() || 'jarvis';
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
    const lower = text.toLowerCase().trim();
    const normalizedWake = this.getNormalizedWakeBase();
    const escapedWake = normalizedWake.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const customPattern = new RegExp(`\\b(?:(?:hey|hay|he|ey|ok|okay|yes|hi|hello|yo|ha|haan|listen)[,\\s]+)?${escapedWake}\\b`, 'i');
    const jarvisAnyPattern =
      /\b(?:(?:hey|hay|he|ey|ok|okay|yes|hi|hello|yo|ha|haan|listen)[,\s]+)?(?:jarvis|jarvish|jarvesh|jarvis's|jarvas|jarvice|jarves|jarviz|javis|jervis|charvis|jarwis|jarvisss|jar[\s-]+vs|जार्विस|जर्विस|जरविस|जार्विश|जारवेश|जॉर्विस)\b|\b(?:hey|hay|ok|okay|yes|hi|listen)[,\s]+(?:service|sarvis|chavis|george)\b/i;
    const hindiWakePattern = /(?:हे|है|हैं|ये|ऐ|अरे|ओ|ओके|यस|हाँ|हां|सुनो)?[\s,]*(?:जार्विस|जारविस|जारवीस|जर्विस|जरविस|जरवीस|जार्विश|जारवेश|जॉर्विस)|(?:हे|ऐ|ओके|यस|सुनो)[\s,]+(?:सर्विस)/i;
    return (
      customPattern.test(lower) ||
      jarvisAnyPattern.test(lower) ||
      hindiWakePattern.test(text) ||
      this.matchesDirectAppCommandWake(text)
    );
  }

  private stripWakePrefix(text: string): string {
    if (this.matchesDirectAppCommandWake(text)) {
      return text.replace(/^(?:hey|hay|he|ey|a|ok|okay|yes|hi|hello|yo|ha|haan|listen|हे|ऐ|ओ|ओके|यस|हाँ|हां|सुनो)[,\s]+/i, '').trim();
    }
    const normalizedWake = this.getNormalizedWakeBase();
    const escapedWake = normalizedWake.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const singleWakeRe = new RegExp(
      `^(?:hey|hay|he|ey|ok|okay|yes|hi|hello|yo|ha|haan|listen|हे|है|हैं|ये|ऐ|अरे|ओ|ओके|यस|हाँ|हां|सुनो)?[,\\s:-]*(?:${escapedWake}|jarvis|jarvish|jarvesh|jarvis's|jarvas|jarvice|jarves|jarviz|javis|jervis|charvis|jarwis|sarvis|chavis|jar[\\s-]+vs|service|george|जार्विस|जारविस|जारवीस|जर्विस|जरविस|जरवीस|जार्विश|जारवेश|जॉर्विस|सर्विस)[,\\s:-]*`,
      'i'
    );
    // Strip repeated wake words (e.g. "Jarvis, Jarvis, Jarvis call mom" -> "call mom")
    let out = text.trim();
    for (let i = 0; i < 4; i++) {
      const next = out.replace(singleWakeRe, '').trim();
      if (next === out) break;
      out = next;
    }
    return out;
  }

  private initNativeAndroidListeners() {
    if (typeof window === 'undefined') return;

    window.addEventListener('jarvis-native-speech', (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;

      if (detail.type === 'state') {
        this.isEngineRunning = Boolean(detail.listening);
        this.onListeningStateChanged?.(this.isListeningDesired || Boolean(detail.listening));
      } else if (detail.type === 'result') {
        const transcript = String(detail.transcript || '').trim();
        const isFinal = Boolean(detail.isFinal);
        if (this.isSpeaking) {
          if (this.isBargeInStopPhrase(transcript)) {
            this.stopSpeaking();
            return;
          }
          if (this.isWakeAckSpeaking) {
            const tLow = transcript.toLowerCase();
            if (tLow.length >= 2 && (!this.lastSpokenTextLower || !this.lastSpokenTextLower.includes(tLow))) {
              this.stopSpeaking();
              this.processRecognizedText(isFinal ? transcript : '', isFinal ? '' : transcript);
            }
            return;
          }
          if (this.matchesStrictWakePhrase(transcript)) {
            const tLow = transcript.toLowerCase();
            if (!this.lastSpokenTextLower || !this.lastSpokenTextLower.includes(tLow)) {
              this.stopSpeaking();
              this.processRecognizedText(isFinal ? transcript : '', isFinal ? '' : transcript);
            }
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
        this.scheduleSilenceClose(10000, false);
        this.onWakeWordTriggered?.();
        this.onCommandHeard?.(command, true);
      } else {
        this.scheduleSilenceClose(10000, false);
        this.onWakeWordTriggered?.();
        this.onCommandHeard?.(`hey ${this.wakeWord}`, true);
      }
    });

    window.addEventListener('jarvis-barge-stop', () => {
      clearTimeout(this.speechFallbackTimer);
      clearTimeout(this.interimCommitTimer);
      clearTimeout(this.wakeAckTimer);
      clearTimeout(this.silenceTimer);
      this.wakeWordActiveUntil = 0;
      this.isPostAnswerFollowUp = false;
      this.isSpeaking = false;
      this.isWakeAckSpeaking = false;
      this.lastTtsEndAt = Date.now();
      this.lastProcessedTranscript = '';
      this.lastProcessedTime = 0;
      this.activeTtsCallbacks = {};
      this.onSpeechEnd?.();
      this.onBargeStop?.();
    });

    window.addEventListener('jarvis-native-tts', (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (!detail) return;
      if (detail.state === 'start') {
        this.isSpeaking = true;
        window.JarvisAndroid?.setTtsSpeakingState?.(true);
        this.onSpeechStart?.();
      } else if (detail.state === 'end') {
        clearTimeout(this.speechFallbackTimer);
        const wasWakeAck = this.isWakeAckSpeaking;
        this.isSpeaking = false;
        this.isWakeAckSpeaking = false;
        this.lastTtsEndAt = Date.now();
        this.lastProcessedTranscript = '';
        this.lastProcessedTime = 0;
        window.JarvisAndroid?.setTtsSpeakingState?.(false);
        this.onSpeechEnd?.();
        this.activeTtsCallbacks.onEnd?.();
        this.activeTtsCallbacks = {};
        if (this.wakeWordActiveUntil > 0) {
          const nextWindowMs = wasWakeAck ? 10000 : 7000;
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
    const trimmedRaw = text.trim();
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

  private computeInterimCommitWaitMs(strippedText: string): number {
    const clean = strippedText.trim().toLowerCase();
    const words = clean.split(/\s+/).filter(Boolean);
    if (this.isIncompleteTrailingPhrase(clean)) {
      return 1550;
    }
    // Instant short 1-shot commands ("open whatsapp", "stop", "what time is it", "flashlight on", "call uthao")
    if (
      words.length <= 3 &&
      !/\b(search|find|youtube|instagram|spotify|google|explain|define|inside|send|whatsapp|message|naha|busy)\b|सर्च|भेजो|इंस्टाग्राम|यूट्यूब/i.test(clean)
    ) {
      return 480;
    }
    // Multi-clause, search, dictation, call-handling or long natural sentences wait until speaker finishes full sentence
    const isSearchOrMultiClause =
      words.length >= 5 ||
      /\b(?:search|find|youtube|yt|instagram|insta|spotify|google|inside|about|between|difference|explain|define|send|whatsapp|message|msg|text|that|saying|ki|naha|bath|busy|aur\s+bol)\b|सर्च|इंस्टाग्राम|यूट्यूब|मैसेज|भेजो|नहा/i.test(
        clean
      );
    return isSearchOrMultiClause ? 1500 : 780;
  }

  private isIntentionalFollowUpCommand(text: string): boolean {
    const clean = text.trim();
    const lower = clean.toLowerCase();
    const words = lower.split(/\s+/).filter(Boolean);
    if (words.length === 0) return false;

    // Ignore obvious side chatter / brother talk ("haan bhai", "theek hai", "acha ruk", "wait", "ek minute")
    if (
      /^(?:haan?|hm+|hmm+|acha+|accha|theek\s+hai|ok(?:ay)?\s+(?:bhai|bro|yaar)|wait(?:\s+a\s+sec(?:ond)?)?|ek\s+minute|ruk\s+(?:ja|bhai)|bhai|bro|yaar|hello\s+bhai|kya\s+kar\s+raha|kuch\s+nahi|chhod|jane\s+de|बात\s+कर|ठीक\s+है|अच्छा|रुको\s+भाई)[.!?\s]*$/i.test(
        lower
      )
    ) {
      return false;
    }

    if (this.isBargeInStopPhrase(clean)) return true;

    const hasActionOrTopicCue =
      /\b(?:what|who|where|when|why|how|which|define|explain|meaning|tell|more|detail|short|summary|again|repeat|translate|hindi|english|open|launch|search|find|play|pause|next|previous|stop|call|dial|answer|pick|end|hang|whatsapp|instagram|insta|spotify|youtube|google|maps|volume|mute|unmute|brightness|wifi|wi-fi|bluetooth|flashlight|torch|silent|vibrate|normal|battery|time|date|unlock|lock|pin|standby|background|busy|naha|bath|uthao|kaat|kholo|bhejo|chalao|bajao|batao)\b/.test(
        lower
      ) ||
      /क्या|कौन|कहाँ|कब|क्यों|कैसे|बताओ|बताइए|समझाओ|खोलो|सर्च|कॉल|मैसेज|भेजो|चलाओ|बजाओ|उठाओ|काट|हिंदी|अंग्रेजी|और/.test(clean) ||
      clean.endsWith('?');

    if (hasActionOrTopicCue) {
      return !this.isIncompleteTrailingPhrase(clean);
    }

    // Require clear 3+ word meaningful follow-up if no explicit command keyword matched
    return words.length >= 3 && !this.isIncompleteTrailingPhrase(clean);
  }

  private isNoiseOrTtsEcho(candidate: string): boolean {
    const lower = candidate.toLowerCase().trim();
    if (!lower || lower.length < 2) return true;
    if (
      /^(?:hai|hain|h|han|haan|hm+|hmm+|uh+|um+|yeh|ye|matlab|kya|movie hai|song hai|sir|ok|okay|yes|no|the|is|are|a|an|है|हैं|हाँ|यह|वो)$/i.test(
        lower
      )
    ) {
      return true;
    }
    const sinceTtsEnd = Date.now() - this.lastTtsEndAt;
    if (this.lastTtsEndAt > 0 && sinceTtsEnd < 1800 && this.lastSpokenTextLower) {
      if (
        this.lastSpokenTextLower.includes(lower) &&
        !this.isBargeInStopPhrase(candidate) &&
        !this.matchesStrictWakePhrase(candidate)
      ) {
        return true;
      }
    }
    return false;
  }

  private processRecognizedText(finalTranscript: string, interimTranscript: string) {
    const candidate = (finalTranscript || interimTranscript).trim();
    if (!candidate || candidate.length < 2) return;
    if (this.isNoiseOrTtsEcho(candidate)) return;

    const hasStrictWakeWord = this.matchesStrictWakePhrase(candidate);

    if (hasStrictWakeWord) {
      if (finalTranscript) {
        const strippedFinal = this.stripWakePrefix(finalTranscript);
        this.scheduleSilenceClose(strippedFinal ? 7500 : 10000, false);
        const now = Date.now();
        if (!this.isBargeInStopPhrase(strippedFinal) && now - this.lastWakeGlowTime > 800) {
          this.lastWakeGlowTime = now;
          this.onWakeWordTriggered?.();
        }
        this.emitCommandDeduped(finalTranscript, true);
        return;
      }

      // Confirm stabilized interim wake phrase before glowing or firing audio chimes (prevents sudden phantom glows)
      const stripped = this.stripWakePrefix(interimTranscript);
      clearTimeout(this.interimCommitTimer);
      clearTimeout(this.wakeAckTimer);
      if (!stripped) {
        this.wakeAckTimer = setTimeout(() => {
          if (!this.isSpeaking) {
            this.scheduleSilenceClose(10000, false);
            const now = Date.now();
            if (now - this.lastWakeGlowTime > 800) {
              this.lastWakeGlowTime = now;
              this.onWakeWordTriggered?.();
            }
            this.emitCommandDeduped(interimTranscript, true);
          }
        }, 210);
      } else {
        const waitMs = this.isBargeInStopPhrase(stripped) ? 140 : this.computeInterimCommitWaitMs(stripped);
        this.interimCommitTimer = setTimeout(() => {
          if (!this.isSpeaking || this.isWakeAckSpeaking) {
            if (this.isBargeInStopPhrase(stripped)) {
              this.emitCommandDeduped(interimTranscript, true);
              return;
            }
            this.scheduleSilenceClose(7500, false);
            const now = Date.now();
            if (now - this.lastWakeGlowTime > 800) {
              this.lastWakeGlowTime = now;
              this.onWakeWordTriggered?.();
            }
            this.emitCommandDeduped(interimTranscript, true);
          }
        }, waitMs);
      }
    } else if (this.isCommandWindowOpen()) {
      if (this.isPostAnswerFollowUp && !this.isIntentionalFollowUpCommand(candidate)) {
        return;
      }
      if (interimTranscript && !finalTranscript) {
        this.scheduleSilenceClose(7500, this.isPostAnswerFollowUp);
        clearTimeout(this.interimCommitTimer);
        if (interimTranscript.trim().length >= 3) {
          const waitMs = this.isBargeInStopPhrase(interimTranscript)
            ? 140
            : this.computeInterimCommitWaitMs(interimTranscript);
          this.interimCommitTimer = setTimeout(() => {
            if ((!this.isSpeaking || this.isWakeAckSpeaking) && this.isCommandWindowOpen()) {
              this.emitCommandDeduped(interimTranscript, false);
            }
          }, waitMs);
        }
        return;
      }

      if (finalTranscript) {
        this.scheduleSilenceClose(7000, this.isPostAnswerFollowUp);
        this.emitCommandDeduped(finalTranscript, false);
      }
    }
  }

  private ensureRecognitionRestart(delayMs: number = 30, attempt: number = 0) {
    clearTimeout(this.restartTimer);
    if (!this.isListeningDesired || !this.autoRestart || this.isSpeaking || this.useNativeAndroidSpeech) {
      return;
    }

    this.restartTimer = setTimeout(() => {
      if (!this.isListeningDesired || this.isEngineRunning || this.isSpeaking || this.useNativeAndroidSpeech) {
        return;
      }

      if (attempt >= 3 || !this.recognition) {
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
        if (attempt < 6) {
          this.ensureRecognitionRestart(Math.min(800, 120 * (attempt + 1)), attempt + 1);
        }
      }
    }, delayMs);
  }

  private startWatchdog() {
    clearInterval(this.watchdogTimer);
    const intervalMs = this.useNativeAndroidSpeech ? 4500 : 1200;
    this.watchdogTimer = setInterval(() => {
      if (!this.isListeningDesired || !this.autoRestart || this.isSpeaking) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        // When app is backgrounded, JarvisBackgroundService manages cool standby independently
        return;
      }
      if (!this.useNativeAndroidSpeech && !this.isEngineRunning) {
        this.ensureRecognitionRestart(60, 0);
      }
    }, intervalMs);
  }

  public ensureStandbyActive() {
    if (!this.isListeningDesired) {
      this.startListening(true);
      return;
    }
    if (this.isSpeaking) return;
    if (this.useNativeAndroidSpeech) {
      if (!this.isEngineRunning) {
        window.JarvisAndroid?.startNativeListening?.();
      }
    } else if (!this.isEngineRunning) {
      this.ensureRecognitionRestart(25, 0);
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
        this.onListeningStateChanged?.(true);
      };

      this.recognition.onend = () => {
        this.isEngineRunning = false;

        if (this.isListeningDesired && this.autoRestart && !this.isSpeaking) {
          this.ensureRecognitionRestart(this.isCommandWindowOpen() ? 120 : 450, 0);
        } else if (!this.isListeningDesired) {
          this.onListeningStateChanged?.(false);
        }
      };

      this.recognition.onerror = (event: any) => {
        this.isEngineRunning = false;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.autoRestart = false;
          this.isListeningDesired = false;
          clearTimeout(this.restartTimer);
          this.onListeningStateChanged?.(false);
          return;
        }
        if (this.isListeningDesired && this.autoRestart && !this.isSpeaking) {
          const calmDelay = (event.error === 'no-speech' || event.error === 'aborted') && !this.isCommandWindowOpen() ? 700 : 250;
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
          const combined = (finalTranscript || interimTranscript).trim();
          if (combined) {
            if (this.isBargeInStopPhrase(combined)) {
              this.stopSpeaking();
              return;
            }
            if (this.isWakeAckSpeaking) {
              const tLow = combined.toLowerCase();
              if (tLow.length >= 2 && (!this.lastSpokenTextLower || !this.lastSpokenTextLower.includes(tLow))) {
                this.stopSpeaking();
                this.processRecognizedText(finalTranscript, interimTranscript);
              }
              return;
            }
            if (this.matchesStrictWakePhrase(combined)) {
              const tLow = combined.toLowerCase();
              if (!this.lastSpokenTextLower || !this.lastSpokenTextLower.includes(tLow)) {
                this.stopSpeaking();
                this.processRecognizedText(finalTranscript, interimTranscript);
              }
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
    this.autoRestart = continuous;
    this.isListeningDesired = true;
    this.startWatchdog();

    if (typeof window !== 'undefined' && window.JarvisAndroid?.startNativeListening && this.useNativeAndroidSpeech) {
      const started = window.JarvisAndroid.startNativeListening();
      if (started) {
        this.onListeningStateChanged?.(true);
        return true;
      }
    }

    if (!this.recognition) {
      this.initRecognition();
    }
    if (!this.recognition) return false;

    this.onListeningStateChanged?.(true);

    if (!this.isEngineRunning && !this.isSpeaking) {
      this.ensureRecognitionRestart(50, 0);
    }
    return true;
  }

  public stopListening() {
    this.autoRestart = false;
    this.isListeningDesired = false;
    clearTimeout(this.restartTimer);
    clearInterval(this.watchdogTimer);
    clearTimeout(this.silenceTimer);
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
    this.onListeningStateChanged?.(false);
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

  public speakText(
    text: string,
    options: {
      langCode?: string;
      rate?: number;
      pitch?: number;
      preferredVoiceName?: string;
      onStart?: () => void;
      onEnd?: () => void;
    } = {}
  ): void {
    if (typeof window === 'undefined') return;
    if (!text || !text.trim()) return;

    const langCode = options.langCode || 'en-US';
    const langPrefix = langCode.split('-')[0].toLowerCase();
    const rate = options.rate || 0.95;
    const pitch = options.pitch || 0.98;
    const isWakeAck = /^(?:yes[\s,]*sir!?|जी\s*सर!?)$/i.test(text.trim());
    this.lastSpokenTextLower = text.toLowerCase().trim();
    this.isWakeAckSpeaking = isWakeAck;

    // Use native Android TTS when running inside APK
    if (window.JarvisAndroid?.speakNativeText || window.JarvisAndroid?.speakNativeHindi) {
      try {
        this.isSpeaking = true;
        window.JarvisAndroid?.setTtsSpeakingState?.(true);
        this.onSpeechStart?.();
        options.onStart?.();
        this.activeTtsCallbacks = { onEnd: options.onEnd };

        const spoken = window.JarvisAndroid.speakNativeText
          ? window.JarvisAndroid.speakNativeText(text, langCode, rate, pitch)
          : window.JarvisAndroid.speakNativeHindi(text, rate, pitch);
        if (spoken) {
          clearTimeout(this.speechFallbackTimer);
          this.speechFallbackTimer = setTimeout(() => {
            if (this.isSpeaking) {
              this.isSpeaking = false;
              this.isWakeAckSpeaking = false;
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
          }, Math.max(550, Math.min(35000, text.length * 105)));
          return;
        }
      } catch {
        this.isWakeAckSpeaking = false;
        window.JarvisAndroid?.setTtsSpeakingState?.(false);
        // Fallback to Web speechSynthesis below
      }
    }

    if (!('speechSynthesis' in window)) {
      options.onEnd?.();
      return;
    }

    window.speechSynthesis.cancel();
    clearTimeout(this.speechFallbackTimer);

    this.isSpeaking = true;
    // Pause browser SpeechRecognition cleanly while TTS speaks so Android/Chrome releases mic focus cleanly
    if (!this.useNativeAndroidSpeech && this.recognition && this.isEngineRunning) {
      try {
        this.recognition.abort();
      } catch {}
      this.isEngineRunning = false;
    }

    this.onSpeechStart?.();
    options.onStart?.();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langCode;
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = 1.0;

    const voices = window.speechSynthesis.getVoices();
    let selectedVoice: SpeechSynthesisVoice | undefined;

    if (options.preferredVoiceName) {
      const pref = voices.find((v) => v.name === options.preferredVoiceName);
      if (pref && pref.lang.toLowerCase().startsWith(langPrefix)) {
        selectedVoice = pref;
      }
    }

    if (!selectedVoice) {
      selectedVoice =
        voices.find(
          (v) =>
            v.lang.toLowerCase() === langCode.toLowerCase() &&
            (v.name.includes('Natural') || v.name.includes('Google'))
        ) ||
        voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase()) ||
        voices.find(
          (v) =>
            v.lang.toLowerCase().startsWith(langPrefix) &&
            (v.name.includes('Natural') || v.name.includes('Google'))
        ) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    }

    if (!selectedVoice && langPrefix === 'hi') {
      selectedVoice = voices.find((v) => v.lang.toLowerCase() === 'en-in');
    }

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    let finished = false;
    const finishSpeaking = () => {
      if (finished) return;
      finished = true;
      clearTimeout(this.speechFallbackTimer);
      const wasWakeAck = this.isWakeAckSpeaking;
      this.isSpeaking = false;
      this.isWakeAckSpeaking = false;
      this.lastTtsEndAt = Date.now();
      this.lastProcessedTranscript = '';
      this.lastProcessedTime = 0;
      this.onSpeechEnd?.();
      options.onEnd?.();

      if (this.wakeWordActiveUntil > 0) {
        const nextWindowMs = wasWakeAck ? 10000 : 7000;
        this.scheduleSilenceClose(nextWindowMs, !wasWakeAck);
      }

      if (this.isListeningDesired && !this.useNativeAndroidSpeech) {
        this.ensureRecognitionRestart(120, 0);
      }
    };

    utterance.onend = finishSpeaking;
    utterance.onerror = (e) => {
      console.warn('Speech synthesis utterance error:', e);
      finishSpeaking();
    };

    this.speechFallbackTimer = setTimeout(finishSpeaking, Math.max(600, Math.min(35000, text.length * 105)));
    window.speechSynthesis.speak(utterance);
  }

  public speakHindi(
    text: string,
    options: {
      langCode?: string;
      rate?: number;
      pitch?: number;
      preferredVoiceName?: string;
      onStart?: () => void;
      onEnd?: () => void;
    } = {}
  ): void {
    this.speakText(text, options);
  }

  public stopSpeaking(skipNativeCall: boolean = false) {
    clearTimeout(this.speechFallbackTimer);
    clearTimeout(this.interimCommitTimer);
    clearTimeout(this.wakeAckTimer);
    if (!skipNativeCall && typeof window !== 'undefined' && window.JarvisAndroid?.stopNativeSpeaking) {
      window.JarvisAndroid.stopNativeSpeaking();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.isSpeaking = false;
    this.isWakeAckSpeaking = false;
    this.lastTtsEndAt = Date.now();
    this.activeTtsCallbacks = {};
    this.onSpeechEnd?.();
  }

  public isCurrentlySpeaking(): boolean {
    return this.isSpeaking;
  }
}

export const jarvisSpeech = new JarvisSpeechEngine();
