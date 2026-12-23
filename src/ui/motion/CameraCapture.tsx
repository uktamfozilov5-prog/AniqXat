import { useCallback, useEffect, useRef, useState } from 'react';

type Lang = 'ru' | 'uz';
type Status = 'starting' | 'live' | 'denied' | 'unavailable';
type Shot = { file: File; url: string };
type Props = { lang: Lang; onClose: () => void; onCapture: (file: File) => void; onPickFile: () => void };

const MAX_SIDE = 2200;
const EXIT_MS = 220;

const text = {
  ru: {
    title: 'Сфотографируйте документ',
    hint: 'Положите документ ровно и целиком в рамку, при хорошем свете',
    starting: 'Включаем камеру…',
    denied: 'Нет доступа к камере. Разрешите доступ в настройках браузера или выберите готовое фото.',
    unavailable: 'Камера не найдена. Выберите готовое фото или PDF.',
    shoot: 'Сделать снимок',
    retake: 'Переснять',
    use: 'Использовать',
    cancel: 'Отмена',
    pick: 'Выбрать файл',
    close: 'Закрыть',
  },
  uz: {
    title: 'Hujjatni suratga oling',
    hint: 'Hujjatni ramkaga tekis va to‘liq, yaxshi yorug‘likda joylang',
    starting: 'Kamera yoqilmoqda…',
    denied: 'Kameraga ruxsat yo‘q. Brauzer sozlamalarida ruxsat bering yoki tayyor rasmni tanlang.',
    unavailable: 'Kamera topilmadi. Tayyor rasm yoki PDF tanlang.',
    shoot: 'Suratga olish',
    retake: 'Qayta olish',
    use: 'Foydalanish',
    cancel: 'Bekor qilish',
    pick: 'Faylni tanlash',
    close: 'Yopish',
  },
};

export function canUseLiveCamera(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia) && window.isSecureContext && !matchMedia('(pointer: coarse)').matches;
}

export function CameraCapture({ lang, onClose, onCapture, onPickFile }: Props) {
  const t = text[lang];
  const video = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const exitTimer = useRef<number>(0);
  const [status, setStatus] = useState<Status>('starting');
  const [shot, setShot] = useState<Shot | null>(null);
  const [flash, setFlash] = useState(0);
  const [closing, setClosing] = useState(false);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  }, []);

  const close = useCallback(() => {
    if (exitTimer.current) return;
    setClosing(true);
    exitTimer.current = window.setTimeout(onClose, EXIT_MS);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unavailable');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then(media => {
        if (cancelled) {
          media.getTracks().forEach(track => track.stop());
          return;
        }
        stream.current = media;
        if (video.current) {
          video.current.srcObject = media;
          video.current.play().catch(() => undefined);
        }
        setStatus('live');
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
        setStatus(denied ? 'denied' : 'unavailable');
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, [stop]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      removeEventListener('keydown', onKey);
    };
  }, [close]);

  useEffect(() => () => clearTimeout(exitTimer.current), []);

  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot.url);
  }, [shot]);

  function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const scale = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(v, 0, 0, canvas.width, canvas.height);
    setFlash(n => n + 1);
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], `aniqxat-${Date.now()}.jpg`, { type: 'image/jpeg' });
      setShot({ file, url: URL.createObjectURL(blob) });
    }, 'image/jpeg', 0.9);
  }

  function use() {
    if (!shot) return;
    stop();
    onCapture(shot.file);
  }

  const live = status === 'live';

  return (
    <div className={`camera-overlay${closing ? ' closing' : ''}`} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="camera-dialog" role="dialog" aria-modal="true" aria-labelledby="camera-title" tabIndex={-1} ref={dialog}>
        <div className="camera-head">
          <h2 id="camera-title">{t.title}</h2>
          <button className="camera-close" type="button" aria-label={t.close} onClick={close}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <div className="camera-stage">
          <video ref={video} playsInline muted autoPlay hidden={!live || Boolean(shot)} />
          {shot && <img src={shot.url} alt="" />}
          {live && !shot && <span className="camera-frame" />}
          {!live && (
            <div className="camera-message">
              {status === 'starting' ? <><span className="spinner" />{t.starting}</> : <span>{status === 'denied' ? t.denied : t.unavailable}</span>}
            </div>
          )}
          <span key={flash} className={`camera-flash${flash ? ' on' : ''}`} />
        </div>
        <p className="camera-hint">{t.hint}</p>
        <div className="camera-actions">
          {shot ? (
            <>
              <button className="camera-secondary" type="button" onClick={() => setShot(null)}>{t.retake}</button>
              <button className="camera-primary" type="button" onClick={use}>{t.use}</button>
            </>
          ) : status === 'denied' || status === 'unavailable' ? (
            <>
              <button className="camera-secondary" type="button" onClick={close}>{t.cancel}</button>
              <button className="camera-primary" type="button" onClick={onPickFile}>{t.pick}</button>
            </>
          ) : (
            <>
              <button className="camera-secondary" type="button" onClick={close}>{t.cancel}</button>
              <button className="camera-primary" type="button" disabled={!live} onClick={capture}>{t.shoot}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
