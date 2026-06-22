import { useCallback, useEffect, useRef, useState } from 'react';
import { trackVoiceStart, trackVoiceStop } from './useVoiceHealth';

type SRConstructor = new () => any;

const SR: SRConstructor | null =
  typeof window !== 'undefined'
    ? ((window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition) ?? null
    : null;

export function useSpeechRecognition(lang: string = 'ru-RU') {
  const supported = !!SR;
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const stop = useCallback(() => {
    const wasListening = !!recognitionRef.current;
    try {
      recognitionRef.current?.stop();
    } catch {
      // already stopped
    }
    recognitionRef.current = null;
    setIsListening(false);
    if (wasListening) trackVoiceStop();
  }, []);

  const start = useCallback(() => {
    if (!SR) {
      setError('Распознавание речи не поддерживается. Используй Chrome или Edge.');
      return;
    }
    setError(null);
    setTranscript('');
    setInterim('');

    const r = new SR();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;

    r.onresult = (e: any) => {
      let finalText = '';
      let interimText = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t + ' ';
        else interimText += t;
      }
      if (finalText) setTranscript(prev => (prev + ' ' + finalText).trim());
      setInterim(interimText);
    };
    r.onerror = (e: any) => {
      const msg = e.error === 'not-allowed'
        ? 'Доступ к микрофону запрещён'
        : e.error === 'no-speech'
          ? 'Голос не услышан'
          : `Ошибка: ${e.error}`;
      setError(msg);
    };
    r.onend = () => {
      const wasListening = !!recognitionRef.current;
      recognitionRef.current = null;
      setIsListening(false);
      if (wasListening) trackVoiceStop();
    };

    try {
      r.start();
      recognitionRef.current = r;
      setIsListening(true);
      trackVoiceStart();
    } catch (e: any) {
      setError(`Не удалось запустить: ${e?.message ?? e}`);
    }
  }, [lang]);

  const reset = useCallback(() => {
    setTranscript('');
    setInterim('');
  }, []);

  useEffect(
    () => () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    },
    [],
  );

  return { supported, isListening, transcript, interim, error, start, stop, reset };
}
