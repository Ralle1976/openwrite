import React, { useState } from 'react';
import { useI18n } from '../i18n/context';

export interface CommentComposerProps {
  /** The quoted text the note answers; absent on a reply composer. */
  quote?: string;
  textPlaceholder: string;
  textAriaLabel: string;
  authorPlaceholder: string;
  authorAriaLabel: string;
  cancelLabel: string;
  submitLabel: string;
  /** Heading above the fields ("Reply"); absent on the new-note composer. */
  heading?: string;
  onCancel: () => void;
  onSubmit: (author: string, text: string) => void;
}

/**
 * The form a margin note is written into — shared by the note a selection
 * starts and the reply a thread receives. The fields and the buttons are the
 * ones of the rail, so both composers speak the rail's language.
 */
export const CommentComposer: React.FC<CommentComposerProps> = ({
  quote,
  textPlaceholder,
  textAriaLabel,
  authorPlaceholder,
  authorAriaLabel,
  cancelLabel,
  submitLabel,
  heading,
  onCancel,
  onSubmit,
}) => {
  const { t } = useI18n();
  const defaultAuthor = t('comments.authorDefault');
  const [author, setAuthor] = useState('');
  const [authorEdited, setAuthorEdited] = useState(false);
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSubmit(author.trim() || defaultAuthor, trimmed);
    setText('');
  };

  return (
    <form className="ow-comment-composer" onSubmit={handleSubmit}>
      {heading && <div className="ow-composer-heading">{heading}</div>}
      {quote && <div className="ow-comment-quote">“{quote}”</div>}
      <input
        type="text"
        className="ow-comment-author-input"
        value={authorEdited ? author : defaultAuthor}
        onChange={(e) => {
          setAuthor(e.target.value);
          setAuthorEdited(true);
        }}
        placeholder={authorPlaceholder}
        aria-label={authorAriaLabel}
      />
      <textarea
        className="ow-comment-textarea"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={textPlaceholder}
        autoFocus
        aria-label={textAriaLabel}
      />
      <div className="ow-comment-composer-actions">
        <button type="button" className="ow-btn" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="submit" className="ow-btn ow-btn-primary" disabled={!text.trim()}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
};
