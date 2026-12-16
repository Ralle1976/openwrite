import React from 'react';
import { inlineSpans } from '../../core/helpInline.mjs';
import type { InlineSpan } from '../../core/helpInline.mjs';

/** A text of the registry with its inline spans: keys to type as <kbd>, the rest as <code>. */
export const Rich: React.FC<{ text: string }> = ({ text }) => (
  <>
    {inlineSpans(text).map((span: InlineSpan, i: number) => {
      if (span.kind === 'text') return <React.Fragment key={i}>{span.text}</React.Fragment>;
      return span.kind === 'keys' ? (
        <kbd key={i}>{span.text}</kbd>
      ) : (
        <code key={i}>{span.text}</code>
      );
    })}
  </>
);
