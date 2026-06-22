import { useCallback, useEffect, useRef, useState } from 'react';
import { getMascot } from '@/constants/mascots';
import { useUserProfile } from './useUserProfile';

interface SpeakOptions {
  rate?: number;
  pitch?: number;
  onEnd?: () => void;
  // Если true — НЕ выставлять u.lang. Помогает, когда в системе нет русского голоса:
  // некоторые движки молча игнорируют speak() с u.lang='ru-RU', если такого голоса нет.
  noLang?: boolean;
}

export function useMascotVoice() {
  const { profile } = useUserProfile();
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voicesCount, setVoicesCount] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const enabledRef = useRef(true);
  const characterVoiceRef = useRef(getMascot(profile.mascotType).voice);
  // Зеркалим quietMode в ref, чтобы speak() мог его читать без замыкания на
  // конкретный рендер. Иначе speak (useCallback с [] deps) увидел бы старое.
  const quietModeRef = useRef(profile.quietMode);

  useEffect(() => {
    characterVoiceRef.current = getMascot(profile.mascotType).voice;
  }, [profile.mascotType]);

  useEffect(() => {
    quietModeRef.current = profile.quietMode;
  }, [profile.quietMode]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      setVoicesCount(voices.length);
      // 1) Если родитель явно выбрал voiceURI в настройках — берём его.
      const userPick = profile.ttsVoiceURI
        ? voices.find(v => v.voiceURI === profile.ttsVoiceURI)
        : null;
      if (userPick) {
        voiceRef.current = userPick;
        return;
      }
      // 2) Автовыбор. Предпочитаем Google/Microsoft (они качественнее
      // системных), потом женский, потом любой русский.
      const ruVoices = voices.filter(v => v.lang.startsWith('ru'));
      const priority = [
        (v: SpeechSynthesisVoice) => /google/i.test(v.name),
        (v: SpeechSynthesisVoice) => /microsoft/i.test(v.name),
        (v: SpeechSynthesisVoice) => /female|жен|alena|milena|katya|tatyana/i.test(v.name),
        () => true,
      ];
      let chosen: SpeechSynthesisVoice | null = null;
      for (const test of priority) {
        chosen = ruVoices.find(test) ?? null;
        if (chosen) break;
      }
      voiceRef.current = chosen;
    };

    pickVoice();
    window.speechSynthesis.onvoiceschanged = pickVoice;

    return () => {
      try {
        window.speechSynthesis.onvoiceschanged = null;
        window.speechSynthesis.cancel();
      } catch {}
    };
    // Перечитываем настройку, если родитель сменил голос в настройках.
  }, [profile.ttsVoiceURI]);

  const speak = useCallback((text: string, opts: SpeakOptions = {}) => {
    if (!enabledRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      opts.onEnd?.();
      return;
    }
    // Санитайз: некоторые движки TTS читают спец-символы вслух (например
    // «бэкслэш», «обратная косая черта», «гильомет»). Убираем/заменяем то,
    // что точно не должно проговариваться.
    const sanitized = text
      .replace(/[«»"„“]/g, '') // кавычки разных видов
      .replace(/[\\]/g, ' ')   // обратный слэш
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    try {
      window.speechSynthesis.cancel();
      try {
        window.speechSynthesis.resume();
      } catch {}

      const u = new SpeechSynthesisUtterance(sanitized);
      // u.lang выставляем ТОЛЬКО если есть конкретный русский голос. Иначе
      // движок может молча провалить speak (известное поведение Chrome без RU-voices).
      if (!opts.noLang && voiceRef.current) {
        u.lang = voiceRef.current.lang;
        u.voice = voiceRef.current;
      }
      u.rate = opts.rate ?? characterVoiceRef.current.rate;
      u.pitch = opts.pitch ?? characterVoiceRef.current.pitch;
      // Фаза 7.1 — в «тихом режиме» маскот говорит тише и чуть медленнее,
      // чтобы вписаться в вечернее настроение. Без отключения голоса.
      if (quietModeRef.current) {
        u.volume = 0.4;
        u.rate = (u.rate ?? 1) * 0.92;
      }
      u.onstart = () => {
        setIsSpeaking(true);
        setLastError(null);
      };
      u.onend = () => {
        setIsSpeaking(false);
        opts.onEnd?.();
      };
      u.onerror = (e: SpeechSynthesisErrorEvent) => {
        setIsSpeaking(false);
        const errType = (e as any)?.error ?? 'unknown';
        setLastError(`onerror: ${errType}`);
        if (typeof console !== 'undefined') {
          console.warn('[TTS] error', e);
        }
        opts.onEnd?.();
      };
      window.speechSynthesis.speak(u);
    } catch (e) {
      setIsSpeaking(false);
      setLastError(`exception: ${String(e)}`);
      if (typeof console !== 'undefined') {
        console.warn('[TTS] speak threw', e);
      }
      opts.onEnd?.();
    }
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setIsSpeaking(false);
  }, []);

  const setEnabled = useCallback(
    (on: boolean) => {
      enabledRef.current = on;
      if (!on) stop();
    },
    [stop],
  );

  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const hasRussian = !!voiceRef.current;

  return { speak, stop, isSpeaking, supported, setEnabled, voicesCount, hasRussian, lastError };
}
