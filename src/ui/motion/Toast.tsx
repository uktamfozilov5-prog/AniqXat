export function Toast({ show, text }: { show: boolean; text: string }) {
  return (
    <div className={`toast${show ? ' show' : ''}`} role="status" aria-live="polite" aria-hidden={!show}>
      <span className="toast-icon">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
      </span>
      {text}
    </div>
  );
}
