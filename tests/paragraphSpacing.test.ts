// @vitest-environment happy-dom
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { describe, expect, it } from 'vitest';
import { HeadingWithSpacing, ParagraphWithSpacing } from '../src/extensions/paragraphSpacing';

/**
 * The editor the app builds: the spacing variants stand in for the bare
 * paragraph and heading of the starter kit.
 */
const createEditor = () =>
  new Editor({
    extensions: [
      StarterKit.configure({ paragraph: false, heading: false }),
      ParagraphWithSpacing,
      HeadingWithSpacing,
    ],
    content: '<p>Body paragraph.</p>',
  });

describe('Paragraph and heading spacing', () => {
  it('keeps the commands of the nodes it extends', () => {
    const editor = createEditor();

    expect(editor.commands.setTextSelection(6)).toBe(true);
    expect(editor.commands.toggleHeading({ level: 2 })).toBe(true);
    expect(editor.getJSON().content?.[0]?.type).toBe('heading');
    expect(editor.commands.setHeading({ level: 1 })).toBe(true);
    expect(editor.getJSON().content?.[0]?.attrs?.level).toBe(1);
    expect(editor.commands.setParagraph()).toBe(true);
    expect(editor.getJSON().content?.[0]?.type).toBe('paragraph');

    editor.destroy();
  });

  it('keeps its own spacing command beside the inherited ones', () => {
    const editor = createEditor();

    expect(editor.commands.setTextSelection(6)).toBe(true);
    expect(editor.commands.toggleHeading({ level: 2 })).toBe(true);
    expect(editor.commands.setParagraphSpacing(12, 6)).toBe(true);
    expect(editor.getJSON().content?.[0]?.attrs).toMatchObject({ level: 2, spaceBefore: 12, spaceAfter: 6 });

    editor.destroy();
  });
});
