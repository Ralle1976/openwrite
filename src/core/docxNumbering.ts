/**
 * The numbering of the Word lists.
 *
 * Word counts a list down through its levels and starts every list of a
 * document on its own: the second ordered list of a document begins at 1
 * again. Both rules live here, so the exporter only has to name a reference
 * and the instance of the list it belongs to.
 */
import { AlignmentType, LevelFormat, type ILevelsOptions } from 'docx';

/** The reference of the ordered lists. */
export const ORDERED_NUMBERING = 'openwrite-ordered';

/** The reference of the bullet lists. */
export const BULLET_NUMBERING = 'openwrite-bullet';

/** The reference of the task lists, one for each state of the checkbox. */
export const TASK_OPEN_NUMBERING = 'openwrite-task-open';
export const TASK_DONE_NUMBERING = 'openwrite-task-done';

/** The number of levels a Word list carries. */
export const WORD_LIST_LEVELS = 9;

/** The indent of a list level, in twips. */
const LEVEL_INDENT = 360;

/** The formats Word counts a list down with. */
const ORDERED_FORMATS = [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN];

/** The glyphs of a bullet list. */
const BULLET_GLYPHS = ['●', '○', '▪'];

function levelIndent(level: number) {
  return { left: LEVEL_INDENT * (level + 1), hanging: 240 };
}

/**
 * The numbering of an ordered list level.
 *
 * The text of a level names the levels above it, so a nested item reads
 * `1.1.` the way Word writes it.
 */
function orderedLevel(level: number): ILevelsOptions {
  const text = Array.from({ length: level + 1 }, (_, index) => `%${index + 1}`).join('.');
  return {
    level,
    format: ORDERED_FORMATS[level % ORDERED_FORMATS.length],
    text: `${text}.`,
    alignment: AlignmentType.START,
    style: { paragraph: { indent: levelIndent(level) } },
  };
}

function bulletLevel(level: number): ILevelsOptions {
  return {
    level,
    format: LevelFormat.BULLET,
    text: BULLET_GLYPHS[level % BULLET_GLYPHS.length],
    alignment: AlignmentType.START,
    style: { paragraph: { indent: levelIndent(level) } },
  };
}

/** The numbering of a task list level; the glyph is the checkbox. */
function taskLevel(level: number, done: boolean): ILevelsOptions {
  return {
    level,
    format: LevelFormat.BULLET,
    text: done ? '☑' : '☐',
    alignment: AlignmentType.START,
    style: { paragraph: { indent: levelIndent(level) } },
  };
}

function levels(count: number, build: (level: number) => ILevelsOptions): ILevelsOptions[] {
  return Array.from({ length: count }, (_, level) => build(level));
}

/** The numbering configurations of a Word document. */
export function wordNumberingConfigs() {
  return [
    { reference: ORDERED_NUMBERING, levels: levels(WORD_LIST_LEVELS, orderedLevel) },
    { reference: BULLET_NUMBERING, levels: levels(WORD_LIST_LEVELS, bulletLevel) },
    {
      reference: TASK_OPEN_NUMBERING,
      levels: levels(WORD_LIST_LEVELS, (level) => taskLevel(level, false)),
    },
    {
      reference: TASK_DONE_NUMBERING,
      levels: levels(WORD_LIST_LEVELS, (level) => taskLevel(level, true)),
    },
  ];
}
