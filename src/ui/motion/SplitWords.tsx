import { Fragment, type CSSProperties } from 'react';

export function SplitWords({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="word"><span style={{ '--i': i } as CSSProperties}>{word}</span></span>
        </Fragment>
      ))}
    </>
  );
}
