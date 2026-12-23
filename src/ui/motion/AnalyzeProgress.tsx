import { useEffect, useState } from 'react';

const steps = {
  ru: ['Читаем документ…', 'Распознаём текст…', 'Готовим объяснение…'],
  uz: ['Hujjat o‘qilmoqda…', 'Matn aniqlanmoqda…', 'Tushuntirish tayyorlanmoqda…'],
};

export function AnalyzeProgress({ lang }: { lang: 'ru' | 'uz' }) {
  const [step, setStep] = useState(0);
  const list = steps[lang];

  useEffect(() => {
    const id = setInterval(() => setStep(s => Math.min(s + 1, list.length - 1)), 2600);
    return () => clearInterval(id);
  }, [list.length]);

  return (
    <div className="analyze-progress" role="status" aria-live="polite">
      <div className="progress-track"><i /></div>
      <div className="analyze-status"><span key={step}>{list[step]}</span></div>
      <div className="skeleton" aria-hidden="true"><i /><i /><i /></div>
    </div>
  );
}
