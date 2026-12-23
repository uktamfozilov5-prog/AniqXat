import { useLayoutEffect, useState } from 'react';

const KEY = 'aniqxat-intro';
const DURATION = 1500;
const SETTLE = 2400;

function shouldPlay(): boolean {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !sessionStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function Intro() {
  const [visible, setVisible] = useState(shouldPlay);

  useLayoutEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      return;
    }
    const root = document.documentElement;
    root.classList.add('intro');
    const hide = setTimeout(() => setVisible(false), DURATION);
    const settle = setTimeout(() => root.classList.remove('intro'), SETTLE);
    return () => {
      clearTimeout(hide);
      clearTimeout(settle);
    };
  }, []);

  if (!visible) return null;

  return (
    <div className="intro-screen" aria-hidden="true">
      <div className="intro-mark">
        <span className="brand-mark">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3h6l5 5v13H5V3h3Zm6 0v6h5M8 13h8M8 17h8" /></svg>
        </span>
        <span>Aniq<span className="brand-soft">Xat</span></span>
      </div>
    </div>
  );
}
