'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * ترحيب صوتي متولّد محليًا (SpeechSynthesis) — مفيش أي ملف صوتي في الريبو
 * ومفيش خدمة خارجية. النص ثابت: «Welcome Ahmed — welcome to Ahmed Media
 * Company».
 *
 * `button` (شاشة الدخول): زرار ظاهر بيكلم بصوت عالي.
 * `auto` (اللوحة): أول لمسة في الصفحة بتشغّل الترحيب مرة واحدة كل تحميل.
 */
const LINE = 'Welcome Ahmed, welcome to Ahmed Media Company';
const GESTURES = ['pointerdown', 'touchstart', 'keydown', 'click'] as const;

function speak(onState: (s: 'idle' | 'playing' | 'blocked') => void, onErr: (m: string) => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onState('blocked');
    onErr('المتصفح ده مش بيدعم النطق.');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(LINE);
    u.lang = 'en-US';
    u.rate = 0.95;
    u.pitch = 1;
    u.volume = 1;
    u.onstart = () => onState('playing');
    u.onend = () => onState('idle');
    u.onerror = () => {
      onState('blocked');
      onErr('المتصفح رفض تشغيل الصوت.');
    };
    window.speechSynthesis.speak(u);
  } catch {
    onState('blocked');
    onErr('تعذّر تشغيل الترحيب.');
  }
}

export default function WelcomeVoice({ mode = 'auto' }: { mode?: 'button' | 'auto' }) {
  const startedRef = useRef(false);
  const [state, setState] = useState<'idle' | 'playing' | 'blocked'>('idle');
  const [err, setErr] = useState('');

  const start = useCallback(() => {
    setErr('');
    speak(setState, setErr);
  }, []);

  useEffect(() => {
    if (mode !== 'auto') return;
    function greet() {
      if (startedRef.current) return;
      startedRef.current = true;
      detach();
      start();
    }
    function detach() {
      for (const g of GESTURES) document.removeEventListener(g, greet, true);
    }
    for (const g of GESTURES) document.addEventListener(g, greet, { capture: true, passive: true });
    return detach;
  }, [mode, start]);

  if (mode !== 'button') return null;

  return (
    <>
      <button type="button" className={`welcome-btn ${state === 'playing' ? 'on' : ''}`} onClick={start}>
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z" />
          <path d="M16.5 8.6a5 5 0 0 1 0 6.8" />
          <path d="M19 6a8.5 8.5 0 0 1 0 12" />
        </svg>
        <span>{state === 'playing' ? 'بيشتغل…' : 'اسمع الترحيب'}</span>
      </button>
      {err && <div className="welcome-err">{err}</div>}
    </>
  );
}
