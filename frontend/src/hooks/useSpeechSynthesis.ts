import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGE_LIST, type SupportedLanguage } from '../schemas/medical.schemas';
import { api, ApiError } from '../services/apiClient';
import { supabase } from '../services/supabaseClient';
import type { TtsStatusResponse, TtsVoiceOption } from '../types/api';
import { pickVoice, splitForCloudTts, toSpeechChunks, type SpeechChunk } from '../utils/speech';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused';
export type TtsProviderMode = 'elevenlabs' | 'web_speech';

const MAX_CLIENT_AUDIO_CACHE = 16;

export function useSpeechSynthesis(language: SupportedLanguage) {
  const isWebSpeechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    isWebSpeechSupported ? window.speechSynthesis.getVoices() : []
  );
  const [ttsStatus, setTtsStatus] = useState<TtsStatusResponse | null>(null);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  const [provider, setProvider] = useState<TtsProviderMode>('web_speech');
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [rate, setRateState] = useState<number>(0.95);
  const [activeSectionLabel, setActiveSectionLabel] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const webChunksRef = useRef<SpeechChunk[]>([]);
  const webIndexRef = useRef<number>(0);
  const cloudChunksRef = useRef<string[]>([]);
  const cloudIndexRef = useRef<number>(0);
  const activeModeRef = useRef<TtsProviderMode>('web_speech');
  const runRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const rateRef = useRef<number>(rate);
  rateRef.current = rate;
  const activeRequestKeyRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightCacheRef = useRef<Map<string, Promise<string>>>(new Map());
  const ttsStatusRef = useRef<TtsStatusResponse | null>(null);
  const ttsStatusPromiseRef = useRef<Promise<TtsStatusResponse | null> | null>(null);

  const loadCloudStatus = useCallback(async (): Promise<TtsStatusResponse | null> => {
    if (!supabase || typeof Audio === 'undefined') return null;
    if (ttsStatusPromiseRef.current) return ttsStatusPromiseRef.current;

    const promise = (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session?.access_token) return null;
        const next = await api.getTtsStatus();
        ttsStatusRef.current = next;
        setTtsStatus(next);
        if (next.configured) {
          setProvider('elevenlabs');
        }
        return next;
      } catch {
        return null;
      } finally {
        ttsStatusPromiseRef.current = null;
      }
    })();

    ttsStatusPromiseRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    void loadCloudStatus();
  }, [loadCloudStatus]);

  useEffect(() => {
    if (!ttsStatus) return;
    const defaultForLang = ttsStatus.voiceMap?.[language] || ttsStatus.defaultVoiceId || '';
    setSelectedVoiceId(defaultForLang);
  }, [ttsStatus, language]);

  useEffect(() => {
    if (!isWebSpeechSupported) return;
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [isWebSpeechSupported]);

  useEffect(() => {
    const urlMap = audioUrlCacheRef.current;
    return () => {
      runRef.current += 1;
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
      if (isWebSpeechSupported) {
        window.speechSynthesis.cancel();
      }
      for (const blobUrl of urlMap.values()) {
        URL.revokeObjectURL(blobUrl);
      }
      urlMap.clear();
    };
  }, [isWebSpeechSupported]);

  const langMeta = useMemo(
    () => LANGUAGE_LIST.find((item) => item.code === language) ?? LANGUAGE_LIST[0]!,
    [language]
  );

  const matchedWebVoice = useMemo(() => pickVoice(voices, language), [voices, language]);

  const activeCloudVoice = useMemo<TtsVoiceOption | null>(() => {
    if (!ttsStatus?.voices.length) return null;
    return (
      ttsStatus.voices.find((v) => v.voice_id === selectedVoiceId) ?? ttsStatus.voices[0] ?? null
    );
  }, [ttsStatus, selectedVoiceId]);

  const hasExactLanguageVoice = useMemo(() => {
    if (ttsStatus?.configured && ttsStatus.supportedLanguages.includes(language)) {
      return true;
    }
    return Boolean(matchedWebVoice);
  }, [ttsStatus, language, matchedWebVoice]);

  const haltWebSpeech = useCallback(() => {
    if (isWebSpeechSupported) {
      window.speechSynthesis.cancel();
    }
  }, [isWebSpeechSupported]);

  const haltAudioElement = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    prefetchAbortRef.current?.abort();
    prefetchAbortRef.current = null;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = '';
    }
  }, []);

  const stop = useCallback(() => {
    runRef.current += 1;
    activeRequestKeyRef.current = null;
    haltAudioElement();
    haltWebSpeech();
    webChunksRef.current = [];
    webIndexRef.current = 0;
    cloudChunksRef.current = [];
    cloudIndexRef.current = 0;
    setStatus('idle');
    setActiveSectionLabel(null);
  }, [haltAudioElement, haltWebSpeech]);

  const playWebFrom = useCallback(
    (startIndex: number, speechRate: number) => {
      if (!isWebSpeechSupported) {
        setStatus('idle');
        setActiveSectionLabel(null);
        setErrorMessage(
          'Your browser does not support Web Speech voice playback. You can still read the full explanation below.'
        );
        return;
      }

      haltAudioElement();
      haltWebSpeech();
      activeModeRef.current = 'web_speech';
      setProvider('web_speech');
      runRef.current += 1;
      const runId = runRef.current;

      const speakNext = (idx: number) => {
        if (runId !== runRef.current) return;
        const chunk = webChunksRef.current[idx];
        if (!chunk) {
          webChunksRef.current = [];
          webIndexRef.current = 0;
          setStatus('idle');
          setActiveSectionLabel(null);
          return;
        }

        webIndexRef.current = idx;
        const utterance = new SpeechSynthesisUtterance(chunk.text);
        utterance.lang = matchedWebVoice?.lang || langMeta.bcp47;
        if (matchedWebVoice) {
          utterance.voice = matchedWebVoice;
        }
        utterance.rate = speechRate;

        utterance.onend = () => {
          speakNext(idx + 1);
        };

        utterance.onerror = (e) => {
          if (runId !== runRef.current || e.error === 'canceled' || e.error === 'interrupted') {
            return;
          }
          setStatus('idle');
          setActiveSectionLabel(null);
          setErrorMessage(
            `Unable to play ${langMeta.name} audio on this browser. The complete written explanation remains readable below.`
          );
        };

        window.speechSynthesis.speak(utterance);
      };

      setStatus('playing');
      speakNext(startIndex);
    },
    [
      isWebSpeechSupported,
      haltAudioElement,
      haltWebSpeech,
      matchedWebVoice,
      langMeta.bcp47,
      langMeta.name,
    ]
  );

  const startWebSpeechFallback = useCallback(
    (text: string, sectionLabel: string, fallbackReason?: string | null) => {
      if (!isWebSpeechSupported) {
        setStatus('idle');
        setActiveSectionLabel(null);
        setErrorMessage(
          fallbackReason ||
            'Voice playback is unavailable in this browser. The complete explanation remains readable below.'
        );
        return;
      }

      const chunks = toSpeechChunks([{ id: sectionLabel, text }]);
      if (chunks.length === 0) return;

      webChunksRef.current = chunks;
      webIndexRef.current = 0;
      setActiveSectionLabel(sectionLabel);

      if (fallbackReason) {
        setErrorMessage(fallbackReason);
      } else if (!matchedWebVoice && language !== 'en') {
        setErrorMessage(
          `No local ${langMeta.name} voice pack was detected on this device. Trying browser speech fallback, and the complete ${langMeta.name} text remains available below.`
        );
      } else {
        setErrorMessage(null);
      }

      playWebFrom(0, rate);
    },
    [isWebSpeechSupported, matchedWebVoice, language, langMeta.name, playWebFrom, rate]
  );

  const fetchOrGetCachedBlobUrl = useCallback(
    async (chunkText: string, voiceId: string | undefined, signal: AbortSignal): Promise<string> => {
      const cacheKey = `${ttsStatus?.modelId || 'default'}|${voiceId || 'default'}|${language}|${chunkText}`;
      const existingUrl = audioUrlCacheRef.current.get(cacheKey);
      if (existingUrl) {
        return existingUrl;
      }

      const inFlight = inFlightCacheRef.current.get(cacheKey);
      if (inFlight) {
        return inFlight;
      }

      const requestPromise = (async () => {
        const res = await api.synthesizeSpeech({
          text: chunkText,
          language,
          ...(voiceId ? { voice_id: voiceId } : {}),
          signal,
        });
        const blobUrl = URL.createObjectURL(res.blob);
        const map = audioUrlCacheRef.current;
        if (map.size >= MAX_CLIENT_AUDIO_CACHE) {
          const oldestKey = map.keys().next().value;
          if (oldestKey) {
            const oldUrl = map.get(oldestKey);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            map.delete(oldestKey);
          }
        }
        map.set(cacheKey, blobUrl);
        return blobUrl;
      })();

      inFlightCacheRef.current.set(cacheKey, requestPromise);
      try {
        return await requestPromise;
      } finally {
        inFlightCacheRef.current.delete(cacheKey);
      }
    },
    [language, ttsStatus?.modelId]
  );

  const playCloudChunkAt = useCallback(
    async (idx: number, speechRate: number, runId: number, fullText: string, sectionLabel: string) => {
      if (runId !== runRef.current) return;
      const chunkText = cloudChunksRef.current[idx];
      if (!chunkText) {
        cloudChunksRef.current = [];
        cloudIndexRef.current = 0;
        activeRequestKeyRef.current = null;
        setStatus('idle');
        setActiveSectionLabel(null);
        return;
      }

      cloudIndexRef.current = idx;
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const currentCloud = ttsStatusRef.current;
        const effectiveVoiceId =
          selectedVoiceId || currentCloud?.voiceMap?.[language] || currentCloud?.defaultVoiceId;
        const cacheHit = audioUrlCacheRef.current.has(
          `${currentCloud?.modelId || 'default'}|${effectiveVoiceId || 'default'}|${language}|${chunkText}`
        );
        if (!cacheHit) {
          setStatus('loading');
        }

        const blobUrl = await fetchOrGetCachedBlobUrl(chunkText, effectiveVoiceId, controller.signal);
        if (runId !== runRef.current || controller.signal.aborted) return;

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        const audio = audioRef.current;
        audio.src = blobUrl;
        audio.playbackRate = speechRate;

        audio.onended = () => {
          void playCloudChunkAt(idx + 1, rateRef.current, runId, fullText, sectionLabel);
        };

        audio.onerror = () => {
          if (runId !== runRef.current) return;
          activeRequestKeyRef.current = null;
          startWebSpeechFallback(
            fullText,
            sectionLabel,
            'Generated audio could not be decoded in this browser. Switched to browser voice fallback.'
          );
        };

        await audio.play();
        if (runId !== runRef.current) return;
        activeModeRef.current = 'elevenlabs';
        setProvider('elevenlabs');
        setStatus('playing');

        // Prefetch the next segment silently while current audio plays so transitions feel seamless
        const nextChunkText = cloudChunksRef.current[idx + 1];
        if (nextChunkText) {
          prefetchAbortRef.current?.abort();
          const pfController = new AbortController();
          prefetchAbortRef.current = pfController;
          void fetchOrGetCachedBlobUrl(nextChunkText, effectiveVoiceId, pfController.signal).catch(
            () => undefined
          );
        }
      } catch (err) {
        if (controller.signal.aborted || runId !== runRef.current) return;
        activeRequestKeyRef.current = null;
        const msg =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'ElevenLabs voice generation unavailable right now.';
        startWebSpeechFallback(fullText, sectionLabel, msg);
      }
    },
    [fetchOrGetCachedBlobUrl, language, selectedVoiceId, startWebSpeechFallback, ttsStatus]
  );

  const speak = useCallback(
    async (text: string, sectionLabel = 'Full Explanation') => {
      const cleaned = text.trim();
      if (!cleaned) return;

      const reqKey = `${language}|${selectedVoiceId}|${sectionLabel}|${cleaned}`;
      if (status === 'loading' && activeRequestKeyRef.current === reqKey) {
        return;
      }

      stop();
      setErrorMessage(null);
      activeRequestKeyRef.current = reqKey;
      setActiveSectionLabel(sectionLabel);

      const currentStatus = ttsStatus ?? (await loadCloudStatus());
      const cloudReady =
        typeof Audio !== 'undefined' &&
        Boolean(currentStatus?.configured) &&
        Boolean(currentStatus?.supportedLanguages.includes(language));

      if (!cloudReady) {
        const reason =
          currentStatus?.configured && !currentStatus.supportedLanguages.includes(language)
            ? `${langMeta.name} is not supported by ElevenLabs model "${currentStatus.modelId}". Using browser speech fallback.`
            : null;
        activeRequestKeyRef.current = null;
        startWebSpeechFallback(cleaned, sectionLabel, reason);
        return;
      }

      const chunks = splitForCloudTts(cleaned);
      if (chunks.length === 0) {
        activeRequestKeyRef.current = null;
        return;
      }

      cloudChunksRef.current = chunks;
      cloudIndexRef.current = 0;
      const runId = runRef.current;
      await playCloudChunkAt(0, rate, runId, cleaned, sectionLabel);
    },
    [
      language,
      selectedVoiceId,
      status,
      stop,
      ttsStatus,
      loadCloudStatus,
      langMeta.name,
      startWebSpeechFallback,
      playCloudChunkAt,
      rate,
    ]
  );

  const pause = useCallback(() => {
    if (status !== 'playing') return;
    if (activeModeRef.current === 'elevenlabs' && audioRef.current) {
      audioRef.current.pause();
      setStatus('paused');
      return;
    }
    if (isWebSpeechSupported) {
      runRef.current += 1;
      haltWebSpeech();
      setStatus('paused');
    }
  }, [status, isWebSpeechSupported, haltWebSpeech]);

  const resume = useCallback(() => {
    if (status !== 'paused') return;
    if (activeModeRef.current === 'elevenlabs' && audioRef.current) {
      audioRef.current.playbackRate = rate;
      void audioRef.current
        .play()
        .then(() => setStatus('playing'))
        .catch(() => {
          setStatus('idle');
          setErrorMessage('Unable to resume ElevenLabs audio playback.');
        });
      return;
    }
    if (isWebSpeechSupported) {
      playWebFrom(webIndexRef.current, rate);
    }
  }, [status, rate, isWebSpeechSupported, playWebFrom]);

  const setRate = useCallback(
    (nextRate: number) => {
      setRateState(nextRate);
      if (activeModeRef.current === 'elevenlabs' && audioRef.current) {
        audioRef.current.playbackRate = nextRate;
      } else if (activeModeRef.current === 'web_speech' && status === 'playing') {
        playWebFrom(webIndexRef.current, nextRate);
      }
    },
    [status, playWebFrom]
  );

  useEffect(() => {
    stop();
    setErrorMessage(null);
  }, [language, stop]);

  const handleSelectVoice = useCallback(
    (voiceId: string) => {
      setSelectedVoiceId(voiceId);
      stop();
      setErrorMessage(null);
    },
    [stop]
  );

  return {
    isSupported: isWebSpeechSupported || Boolean(ttsStatus?.configured),
    provider: ttsStatus?.configured ? provider : ('web_speech' as TtsProviderMode),
    status,
    rate,
    setRate,
    activeSectionLabel,
    hasExactLanguageVoice,
    matchedVoiceName:
      (ttsStatus?.configured && activeCloudVoice?.name) || matchedWebVoice?.name || null,
    voices: ttsStatus?.voices ?? [],
    selectedVoiceId,
    setSelectedVoiceId: handleSelectVoice,
    errorMessage,
    speak,
    pause,
    resume,
    stop,
  };
}
