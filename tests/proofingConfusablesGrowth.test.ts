/**
 * Schreibprüfung — the rules `AT-E43` adds, each with the reading that leaves
 * no other interpretation, the neighbourhood that ends it and the boundary it
 * must not reach across.
 *
 * The list is short on purpose: a rule that cannot name the reading that
 * leaves no other interpretation stays out, and the second describe block
 * keeps the words such a rule would have mis-reported quiet.
 */
import { describe, expect, it } from 'vitest';
import { Schema, type Node as PMNode } from '@tiptap/pm/model';
import { collectProofIssues } from '../src/core/proofing/check';
import type { ProofIssue, ProofLanguage } from '../src/core/proofing/types';

const testSchema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', toDOM: () => ['p', 0] },
    text: { group: 'inline' },
  },
});

function docOf(paragraphs: string[]): PMNode {
  return testSchema.node(
    'doc',
    null,
    paragraphs.map((paragraph) =>
      testSchema.node('paragraph', null, paragraph ? [testSchema.text(paragraph)] : []),
    ),
  );
}

/** Only the context findings — the dictionary tier has its own tests. */
function confusablesOf(text: string, language: ProofLanguage): string[] {
  return collectProofIssues(docOf([text]), { language, ignored: new Set() })
    .filter((issue: ProofIssue) => issue.kind === 'confusable')
    .map((issue: ProofIssue) => `${issue.text}→${issue.replacement}`);
}

describe('advice und advise', () => {
  it('reports the noun behind a modal and behind an infinitive', () => {
    expect(confusablesOf('You can advice the team.', 'en')).toEqual(['advice→advise']);
    expect(confusablesOf('She will advice you tomorrow.', 'en')).toEqual(['advice→advise']);
    expect(confusablesOf('We need to advice the board.', 'en')).toEqual(['advice→advise']);
    expect(confusablesOf('Please advice us soon.', 'en')).toEqual(['advice→advise']);
  });

  it('reports the verb behind a determiner and behind a describing adjective', () => {
    expect(confusablesOf('The advise was clear.', 'en')).toEqual(['advise→advice']);
    expect(confusablesOf('Her advise mattered.', 'en')).toEqual(['advise→advice']);
    expect(confusablesOf('That was good advise.', 'en')).toEqual(['advise→advice']);
    expect(confusablesOf('They took legal advise.', 'en')).toEqual(['advise→advice']);
  });

  it('leaves both words alone where the context names neither reading', () => {
    // A subject or an object of its own — the context word decides nothing.
    expect(confusablesOf('Advice is cheap.', 'en')).toEqual([]);
    expect(confusablesOf('We advise caution.', 'en')).toEqual([]);
    expect(confusablesOf('Good advice and sound advise differ.', 'en')).toEqual(['advise→advice']);
    expect(confusablesOf('They advise and we advice.', 'en')).toEqual([]);
  });

  it('keeps the capital of the sentence and stops at a comma', () => {
    expect(confusablesOf('Please advice us.', 'en')).toEqual(['advice→advise']);
    expect(confusablesOf('We asked her, advise in hand.', 'en')).toEqual([]);
    // A hyphen is not the space the rule needs.
    expect(confusablesOf('to-advice', 'en')).toEqual([]);
  });
});

describe('wie und als', () => {
  it('reports a "wie" directly behind a comparative', () => {
    expect(confusablesOf('Das ist besser wie gestern.', 'de')).toEqual(['wie→als']);
    expect(confusablesOf('Er ist größer wie ich.', 'de')).toEqual(['wie→als']);
    expect(confusablesOf('Sie läuft schneller wie er.', 'de')).toEqual(['wie→als']);
  });

  it('leaves the readings of its own alone', () => {
    // "so" is no comparative, so the comparison stays quiet.
    expect(confusablesOf('Er ist so groß wie ich.', 'de')).toEqual([]);
    // "weiter wie" and "mehr wie" carry a reading that is correct as it stands.
    expect(confusablesOf('Es geht weiter wie bisher.', 'de')).toEqual([]);
    expect(confusablesOf('Das ist mehr wie ein Witz.', 'de')).toEqual([]);
    // No comparative in front at all.
    expect(confusablesOf('Er kam wie immer.', 'de')).toEqual([]);
  });

  it('stops at a comma, at a hyphen and at the end of a paragraph', () => {
    expect(confusablesOf('Besser wie gestern war es nicht.', 'de')).toEqual(['wie→als']);
    expect(confusablesOf('Es ist besser, wie immer, wenn er da ist.', 'de')).toEqual([]);
    expect(confusablesOf('besser-wie', 'de')).toEqual([]);
    // The context must not reach into the next paragraph.
    expect(
      collectProofIssues(docOf(['Es ist besser', 'wie gestern']), {
        language: 'de',
        ignored: new Set(),
      }).filter((issue: ProofIssue) => issue.kind === 'confusable'),
    ).toEqual([]);
  });
});

describe('wieder und wider — was nicht in die Liste gehört', () => {
  it('leaves the adverb "wieder" alone, also in front of a noun', () => {
    // "wieder Vernunft" is a correct sentence of its own — "Er will wieder
    // Vernunft lernen" — so no rule may read it as the fixed phrase.
    expect(confusablesOf('Er kommt wieder.', 'de')).toEqual([]);
    expect(confusablesOf('Er will wieder Vernunft lernen.', 'de')).toEqual([]);
    expect(confusablesOf('Der Stand der Dinge ist klar.', 'de')).toEqual([]);
  });
});

describe('the words a context rule must never mis-report', () => {
  it('keeps the ordinary English sentences of a document quiet', () => {
    const sentences = [
      'It costs more than ten euros.',
      'This one is better than that one.',
      'The effect of the change was small.',
      'The change did not affect the result.',
      'A loose screw fell out of the frame.',
      'They will lose the match.',
      'The principle of least surprise applies.',
      'The principal of the school spoke.',
      'She gave me a compliment.',
      'The two colours complement each other.',
      'The stationary bike is broken.',
      'We ordered stationery for the office.',
      'Rules that accept input must validate it.',
      'Everyone except Anna joined.',
      'Compared to pretty much everything, this is cheap.',
      'It is rather far from here.',
    ];
    for (const sentence of sentences) {
      expect(confusablesOf(sentence, 'en'), sentence).toEqual([]);
    }
  });

  it('keeps the ordinary German sentences of a document quiet', () => {
    const sentences = [
      'Wir sind seit gestern hier.',
      'Sie sind seit Montag weg.',
      'Das ist scheinbar richtig.',
      'Er hat seine Gründe wegen der Kosten genannt.',
      'Der Stand der Dinge ist klar.',
      'Es geht weiter wie bisher.',
      'Das ist mehr wie ein Witz.',
      'Er ist so groß wie ich.',
    ];
    for (const sentence of sentences) {
      expect(confusablesOf(sentence, 'de'), sentence).toEqual([]);
    }
  });
});
