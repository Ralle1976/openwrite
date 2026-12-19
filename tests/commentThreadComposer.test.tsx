// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CommentsRail } from '../src/components/CommentsRail';
import { CommentComposer } from '../src/components/CommentComposer';
import { I18nProvider } from '../src/i18n/context';
import type { DocumentComment } from '../src/types/document';

const parent = (): DocumentComment => ({
  id: 'c1',
  author: 'Ana',
  text: 'Opening note',
  quote: 'first paragraph',
  createdAt: '2026-01-02T09:00:00.000Z',
  resolved: false,
});

const replyCard = (): DocumentComment => ({
  id: 'r1',
  parentId: 'c1',
  author: 'Ben',
  text: 'A reply',
  quote: '',
  createdAt: '2026-01-02T10:00:00.000Z',
  resolved: false,
});

const railProps = (comments: DocumentComment[]) => ({
  comments,
  filter: 'all' as const,
  onFilterChange: vi.fn(),
  activeCommentId: null,
  onSelectComment: vi.fn(),
  onToggleResolve: vi.fn(),
  onDeleteComment: vi.fn(),
  pendingDraft: null,
  onStartDraftFromSelection: vi.fn(),
  onCancelDraft: vi.fn(),
  onSubmitDraft: vi.fn(),
  onSubmitReply: vi.fn(),
  canCommentSelection: true,
});

describe('CommentsRail threading', () => {
  it('renders the reply under its parent with a thread badge on the parent', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <CommentsRail {...railProps([parent(), replyCard()])} />
      </I18nProvider>,
    );
    expect(html).toContain('is-reply');
    expect(html.match(/aria-expanded/g)).toHaveLength(1);
    expect(html).toContain('ow-comment-thread-badge');
  });

  it('offers the reply control once per top-level note', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <CommentsRail {...railProps([parent(), replyCard()])} />
      </I18nProvider>,
    );
    expect(html.match(/ow-comment-thread-badge/g)).toHaveLength(1);
    expect(html.match(/aria-expanded/g)).toHaveLength(1);
  });

  it('nests a reply that arrives ahead of its parent in the list', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <CommentsRail {...railProps([replyCard(), parent()])} />
      </I18nProvider>,
    );
    expect(html).toContain('is-reply');
    expect(html.match(/ow-comment-thread-badge/g)).toHaveLength(1);
  });
});

describe('CommentComposer', () => {
  it('renders the reply composer with heading and quote and a disabled submit', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <CommentComposer
          quote="first paragraph"
          heading="Reply"
          textPlaceholder="Write the note"
          textAriaLabel="Note text"
          authorPlaceholder="Author"
          authorAriaLabel="Author name"
          cancelLabel="Cancel"
          submitLabel="Reply"
          onCancel={vi.fn()}
          onSubmit={vi.fn()}
        />
      </I18nProvider>,
    );
    expect(html).toContain('ow-composer-heading');
    expect(html).toContain('first paragraph');
    expect(html.match(/disabled/g)).toHaveLength(1);
  });

  it('keeps the note while the author field shows the default author', () => {
    const html = renderToStaticMarkup(
      <I18nProvider>
        <CommentComposer
          textPlaceholder="Write the note"
          textAriaLabel="Note text"
          authorPlaceholder="Author"
          authorAriaLabel="Author name"
          cancelLabel="Cancel"
          submitLabel="Reply"
          onCancel={vi.fn()}
          onSubmit={vi.fn()}
        />
      </I18nProvider>,
    );
    expect(html).toContain('value="Editor"');
  });
});
