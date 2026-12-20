import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INITIAL_SPEECH_PLAYBACK_STATE,
  SpeechSynthesisService,
  buildMessageSpeechText,
  isSpeechSynthesisSupported,
  listAvailableVoices,
  type SpeechPlaybackState,
  type SpeechReadingMode,
  type VoiceOption,
} from '../services/voice';
import type { ChatMessage } from '../services/ai';
import type { PlaybackSpeed } from '../types/audio';

interface UseSpeechPlaybackOptions {
  speed: PlaybackSpeed;
  voiceURI: string;
  language: string;
  defaultReadingMode: SpeechReadingMode;
}

export function useSpeechPlayback({
  speed,
  voiceURI,
  language,
  defaultReadingMode,
}: UseSpeechPlaybackOptions) {
  const [state, setState] = useState<SpeechPlaybackState>(() => ({
    ...INITIAL_SPEECH_PLAYBACK_STATE,
    readingMode: defaultReadingMode,
    isSupported: isSpeechSynthesisSupported(),
  }));
  const [voices, setVoices] = useState<VoiceOption[]>(() => listAvailableVoices());
  const serviceRef = useRef<SpeechSynthesisService | null>(null);

  useEffect(() => {
    const service = new SpeechSynthesisService();
    serviceRef.current = service;
    const unsubscribe = service.subscribe(setState);

    const handleBeforeUnload = () => {
      service.dispose();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      unsubscribe();
      service.dispose();
      serviceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isSpeechSynthesisSupported()) {
      return;
    }
    const refreshVoices = () => {
      setVoices(listAvailableVoices());
    };
    refreshVoices();
    const synthesis = window.speechSynthesis;
    if (typeof synthesis.addEventListener === 'function') {
      synthesis.addEventListener('voiceschanged', refreshVoices);
      return () => {
        synthesis.removeEventListener('voiceschanged', refreshVoices);
      };
    }
    const prevHandler = synthesis.onvoiceschanged;
    synthesis.onvoiceschanged = refreshVoices;
    return () => {
      synthesis.onvoiceschanged = prevHandler ?? null;
    };
  }, []);

  useEffect(() => {
    serviceRef.current?.setRate(speed);
  }, [speed]);

  useEffect(() => {
    serviceRef.current?.setVoiceConfig(voiceURI, language);
  }, [voiceURI, language]);

  const speakMessage = useCallback(
    (
      message: ChatMessage,
      conversationId: string,
      title: string,
      overrideMode?: SpeechReadingMode
    ) => {
      const service = serviceRef.current;
      if (!service) {
        return;
      }
      const mode = overrideMode ?? defaultReadingMode;
      const text = buildMessageSpeechText(message, mode);
      service.speak({
        messageId: message.id,
        conversationId,
        readingMode: mode,
        title,
        text,
        speed,
        voiceURI,
        language,
      });
    },
    [defaultReadingMode, language, speed, voiceURI]
  );

  const pause = useCallback(() => {
    serviceRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    serviceRef.current?.resume();
  }, []);

  const stop = useCallback(() => {
    serviceRef.current?.stop();
  }, []);

  const replay = useCallback(() => {
    serviceRef.current?.replay();
  }, []);

  const toggleMessagePlayback = useCallback(
    (
      message: ChatMessage,
      conversationId: string,
      title: string,
      overrideMode?: SpeechReadingMode
    ) => {
      const mode = overrideMode ?? defaultReadingMode;
      const current = serviceRef.current?.getState();
      if (
        current &&
        current.messageId === message.id &&
        current.readingMode === mode
      ) {
        if (current.status === 'speaking') {
          pause();
          return;
        }
        if (current.status === 'paused') {
          resume();
          return;
        }
      }
      speakMessage(message, conversationId, title, mode);
    },
    [defaultReadingMode, pause, resume, speakMessage]
  );

  return {
    playbackState: state,
    availableVoices: voices,
    speakMessage,
    toggleMessagePlayback,
    pausePlayback: pause,
    resumePlayback: resume,
    stopPlayback: stop,
    replayPlayback: replay,
  };
}
