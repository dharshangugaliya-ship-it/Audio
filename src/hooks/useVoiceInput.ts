import { useCallback, useEffect, useRef, useState } from 'react';
import {
  INITIAL_VOICE_INPUT_STATE,
  VoiceInputService,
  isSpeechRecognitionSupported,
  mergeTranscriptIntoDraft,
  type VoiceInputState,
} from '../services/voice';

interface UseVoiceInputOptions {
  currentInput: string;
  language: string;
  autoSubmitVoice: boolean;
  disabled?: boolean;
  onInputChange: (nextValue: string) => void;
  onAutoSubmit?: (value: string) => void;
}

export function useVoiceInput({
  currentInput,
  language,
  autoSubmitVoice,
  disabled = false,
  onInputChange,
  onAutoSubmit,
}: UseVoiceInputOptions) {
  const [state, setState] = useState<VoiceInputState>(() => ({
    ...INITIAL_VOICE_INPUT_STATE,
    isSupported: isSpeechRecognitionSupported(),
  }));

  const serviceRef = useRef<VoiceInputService | null>(null);
  const baseDraftRef = useRef('');
  const currentInputRef = useRef(currentInput);
  currentInputRef.current = currentInput;
  const autoSubmitRef = useRef(autoSubmitVoice);
  autoSubmitRef.current = autoSubmitVoice;
  const onInputChangeRef = useRef(onInputChange);
  onInputChangeRef.current = onInputChange;
  const onAutoSubmitRef = useRef(onAutoSubmit);
  onAutoSubmitRef.current = onAutoSubmit;
  const successTimerRef = useRef<number | null>(null);

  const clearSuccessTimer = useCallback(() => {
    if (successTimerRef.current !== null) {
      window.clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    serviceRef.current = new VoiceInputService();
    return () => {
      clearSuccessTimer();
      serviceRef.current?.dispose();
      serviceRef.current = null;
    };
  }, [clearSuccessTimer]);

  const stopRecording = useCallback(() => {
    serviceRef.current?.stop();
  }, []);

  const cancelRecording = useCallback(() => {
    clearSuccessTimer();
    const restoreDraft = baseDraftRef.current;
    serviceRef.current?.cancel();
    onInputChangeRef.current(restoreDraft);
    setState({
      ...INITIAL_VOICE_INPUT_STATE,
      isSupported: isSpeechRecognitionSupported(),
    });
  }, [clearSuccessTimer]);

  const clearError = useCallback(() => {
    clearSuccessTimer();
    setState((prev) => ({
      ...prev,
      status: 'idle',
      errorCode: null,
      errorMessage: null,
      interimTranscript: '',
      finalTranscript: '',
    }));
  }, [clearSuccessTimer]);

  const startRecording = useCallback(() => {
    if (disabled) {
      return;
    }
    const service = serviceRef.current;
    if (!service) {
      return;
    }
    clearSuccessTimer();
    baseDraftRef.current = currentInputRef.current;

    setState({
      status: 'requesting-permission',
      errorCode: null,
      errorMessage: null,
      interimTranscript: '',
      finalTranscript: '',
      isSupported: isSpeechRecognitionSupported(),
    });

    void service.start(language, {
      onStatusChange: (status) => {
        setState((prev) => ({
          ...prev,
          status,
          errorCode: null,
          errorMessage: null,
        }));
      },
      onTranscriptUpdate: (finalText, interimText) => {
        setState((prev) => ({
          ...prev,
          finalTranscript: finalText,
          interimTranscript: interimText,
        }));
        const previewSpoken = [finalText, interimText].filter(Boolean).join(' ').trim();
        if (previewSpoken) {
          onInputChangeRef.current(
            mergeTranscriptIntoDraft(baseDraftRef.current, previewSpoken)
          );
        }
      },
      onComplete: (finalText) => {
        const cleaned = finalText.trim();
        if (!cleaned) {
          onInputChangeRef.current(baseDraftRef.current);
          setState({
            status: 'idle',
            errorCode: null,
            errorMessage: null,
            interimTranscript: '',
            finalTranscript: '',
            isSupported: isSpeechRecognitionSupported(),
          });
          return;
        }

        const merged = mergeTranscriptIntoDraft(baseDraftRef.current, cleaned);
        onInputChangeRef.current(merged);

        if (autoSubmitRef.current && onAutoSubmitRef.current) {
          setState({
            status: 'idle',
            errorCode: null,
            errorMessage: null,
            interimTranscript: '',
            finalTranscript: '',
            isSupported: isSpeechRecognitionSupported(),
          });
          onAutoSubmitRef.current(merged);
          return;
        }

        setState({
          status: 'success',
          errorCode: null,
          errorMessage: null,
          interimTranscript: '',
          finalTranscript: cleaned,
          isSupported: isSpeechRecognitionSupported(),
        });

        successTimerRef.current = window.setTimeout(() => {
          setState((prev) =>
            prev.status === 'success'
              ? {
                  ...prev,
                  status: 'idle',
                  finalTranscript: '',
                }
              : prev
          );
        }, 3200);
      },
      onError: (code, message) => {
        onInputChangeRef.current(baseDraftRef.current);
        setState({
          status: 'error',
          errorCode: code,
          errorMessage: message,
          interimTranscript: '',
          finalTranscript: '',
          isSupported: isSpeechRecognitionSupported(),
        });
      },
      onCancel: () => {
        setState({
          ...INITIAL_VOICE_INPUT_STATE,
          isSupported: isSpeechRecognitionSupported(),
        });
      },
    });
  }, [clearSuccessTimer, disabled, language]);

  const toggleRecording = useCallback(() => {
    if (state.status === 'listening' || state.status === 'requesting-permission') {
      stopRecording();
      return;
    }
    if (state.status === 'processing') {
      return;
    }
    startRecording();
  }, [startRecording, state.status, stopRecording]);

  return {
    voiceInputState: state,
    startRecording,
    stopRecording,
    cancelRecording,
    toggleRecording,
    clearVoiceError: clearError,
  };
}
