/**
 * Schreibprüfung — the words that are spelled correctly and still wrong in
 * their context (`AT-E28`).
 *
 * The precision of these rules is the whole point, so every rule is checked
 * against the readings it must leave alone.
 */
import { describe, expect, it } from 'vitest';
import { Schema, type Node as PMNode } from '@tiptap/pm/model';
import { collectProofIssues, MAX_PROOF_ISSUES } from '../src/core/proofing/check';
import { confusableKey, indexConfusables } from '../src/core/proofing/confusables';
import { DE_CONFUSABLES } from '../src/core/proofing/confusablesDe';
import { EN_CONFUSABLES } from '../src/core/proofing/confusablesEn';
import { PROOF_LEXICONS } from '../src/core/proofing/lexicon';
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

function issuesOf(text: string, language: ProofLanguage, ignored: string[] = []): ProofIssue[] {
  return collectProofIssues(docOf([text]), { language, ignored: new Set(ignored) });
}

/** The replacements the rules offer for a text, in document order. */
function fixesOf(text: string, language: ProofLanguage): string[] {
  return issuesOf(text, language).map((issue) => `${issue.text}→${issue.replacement}`);
}

describe('the confusable rules of the lexicon', () => {
  it('keeps every rule usable', () => {
    for (const language of ['en', 'de'] as ProofLanguage[]) {
      const rules = language === 'en' ? EN_CONFUSABLES : DE_CONFUSABLES;
      expect(rules.length).toBeGreaterThan(5);

      const keys = new Set<string>();
      for (const rule of rules) {
        const where = `${language}:${rule.wrong}`;
        expect(rule.wrong, where).toBe(rule.wrong.toLowerCase());
        expect(rule.right, where).toBe(rule.right.toLowerCase());
        expect(rule.right, where).not.toBe(rule.wrong);
        expect(rule.after ?? rule.before ?? rule.beforeAny, `${where} names no context`).toBeDefined();
        for (const word of [...(rule.after ?? []), ...(rule.before ?? []), ...(rule.beforeAny ?? [])]) {
          expect(word.length, where).toBeGreaterThan(0);
        }
        // Two rules that read the same context would fight over one finding.
        const key = confusableKey(rule);
        expect(keys.has(key), `${language}: duplicate rule ${key}`).toBe(false);
        keys.add(key);
      }
    }
  });

  it('indexes the rules by the word they look at', () => {
    const index = indexConfusables(DE_CONFUSABLES);
    expect(index.get('das')).toHaveLength(7);
    expect(index.get('wieder')).toHaveLength(4);
    expect(index.get('vielleicht')).toBeUndefined();

    // The lexicon of a language carries every rule of its list.
    for (const [language, rules] of [
      ['de', DE_CONFUSABLES],
      ['en', EN_CONFUSABLES],
    ] as [ProofLanguage, typeof DE_CONFUSABLES][]) {
      const words = new Set(rules.map((rule) => rule.wrong));
      expect([...PROOF_LEXICONS[language].confusables.keys()].sort()).toEqual([...words].sort());
    }
  });

  it('names the ignore key after the word and its context', () => {
    expect(confusableKey({ wrong: 'das', right: 'dass', after: ['es'] })).toBe('das es');
    expect(confusableKey({ wrong: 'seit', right: 'seid', before: ['ihr'] })).toBe('ihr seit');
    expect(confusableKey({ wrong: 'to', right: 'too', after: ['Much'], cased: true })).toBe(
      'to much',
    );
  });
});

describe('das und dass', () => {
  it('reports a "das" that stands directly in front of a subject pronoun', () => {
    expect(fixesOf('Ich weiß, das es regnet.', 'de')).toEqual(['das→dass']);
    expect(fixesOf('Wir hoffen, das sie kommt.', 'de')).toEqual(['das→dass']);
    expect(fixesOf('Er sagt, das wir das machen müssen.', 'de')).toEqual(['das→dass']);
    expect(fixesOf('Ich glaube, das ich das schaffe.', 'de')).toEqual(['das→dass']);
    expect(fixesOf('Sie meint, das man das tun kann.', 'de')).toEqual(['das→dass']);
    expect(fixesOf('Ich weiß, das er das tut.', 'de')).toEqual(['das→dass']);
    expect(fixesOf('Ich weiß, das du das tust.', 'de')).toEqual(['das→dass']);
  });

  it('keeps the capital of a sentence', () => {
    expect(fixesOf('Das es regnet, weiß ich.', 'de')).toEqual(['Das→Dass']);
  });

  it('leaves every other "das" alone', () => {
    // A demonstrative needs a comma behind it — and a comma ends the context.
    expect(fixesOf('Er zeigte auf das, es war blau.', 'de')).toEqual([]);
    expect(fixesOf('Er zeigte auf das. Es war blau.', 'de')).toEqual([]);
    // An article, a relative pronoun and a noun phrase.
    expect(fixesOf('Das Haus ist groß und das Dach ist rot.', 'de')).toEqual([]);
    expect(fixesOf('Er sah das es nicht.', 'de')).toEqual(['das→dass']);
    expect(fixesOf('Das ist das, was ich meine.', 'de')).toEqual([]);
    // "ihr" can be a possessive behind a demonstrative, so it is no subject here.
    expect(fixesOf('Er meinte das ihr Haus.', 'de')).toEqual([]);
    // The pronouns that are also nouns keep their capital: "das Es", "das
    // Ich", "das Du" and "das Wir" are terms of their own.
    expect(fixesOf('Das Es ist ein Begriff der Psychoanalyse.', 'de')).toEqual([]);
    expect(fixesOf('Das Ich ist ein Begriff der Psychoanalyse.', 'de')).toEqual([]);
    expect(fixesOf('Wir bieten das Du an.', 'de')).toEqual([]);
    // A hyphen is not the space the rule needs.
    expect(fixesOf('das-es', 'de')).toEqual([]);
    // The context must not reach into the next paragraph.
    expect(collectProofIssues(docOf(['Ich weiß das', 'es regnet']), { language: 'de', ignored: new Set() })).toEqual([]);
  });
});

describe('seit und seid', () => {
  it('reports a "seit" that stands directly behind "ihr"', () => {
    expect(fixesOf('Ihr seit spät dran.', 'de')).toEqual(['seit→seid']);
    expect(fixesOf('Ihr seit die Besten.', 'de')).toEqual(['seit→seid']);
  });

  it('leaves a temporal "seit" alone', () => {
    expect(fixesOf('Seit dem Tag ist das so.', 'de')).toEqual([]);
    expect(fixesOf('Seit ihr hier seid, ist es still.', 'de')).toEqual([]);
    expect(fixesOf('Ihr, seit wann seid ihr hier?', 'de')).toEqual([]);
    expect(fixesOf('Seit Jahren ist das so.', 'de')).toEqual([]);
  });
});

describe('wieder und wider', () => {
  it('reports the fixed phrases with the preposition "wider"', () => {
    expect(fixesOf('Wieder Erwarten kam er.', 'de')).toEqual(['Wieder→Wider']);
    expect(fixesOf('Er tat das wieder Willen.', 'de')).toEqual(['wieder→wider']);
    expect(fixesOf('Er handelte wieder besseres Wissen.', 'de')).toEqual(['wieder→wider']);
    expect(fixesOf('Er sagte das wieder allen Ernstes.', 'de')).toEqual(['wieder→wider']);
  });

  it('leaves the adverb "wieder" alone', () => {
    expect(fixesOf('Er kommt wieder.', 'de')).toEqual([]);
    expect(fixesOf('Er will wieder wissen, ob das stimmt.', 'de')).toEqual([]);
    expect(fixesOf('Er will wieder erwarten, dass es klappt.', 'de')).toEqual([]);
    expect(fixesOf('Er kommt wieder, Erwarten hin oder her.', 'de')).toEqual([]);
  });
});

describe('its und it’s', () => {
  it('reports an "its" that no possessive can be followed by', () => {
    expect(fixesOf('Its the best one.', 'en')).toEqual(["Its→It's"]);
    expect(fixesOf('The report says its not ready.', 'en')).toEqual(["its→it's"]);
    expect(fixesOf('The team says its been a long week.', 'en')).toEqual(["its→it's"]);
    expect(fixesOf('The plan says its going well.', 'en')).toEqual(["its→it's"]);
  });

  it('leaves the possessive "its" alone', () => {
    expect(fixesOf('The company and its own house.', 'en')).toEqual([]);
    expect(fixesOf('The plan has its only weakness here.', 'en')).toEqual([]);
    expect(fixesOf('The story has its very own tone.', 'en')).toEqual([]);
    expect(fixesOf('The lake has its still water.', 'en')).toEqual([]);
    expect(fixesOf('The house lost its colour.', 'en')).toEqual([]);
    // An adverb in front of an adjective is a reading of its own.
    expect(fixesOf('The house passed to its then owner.', 'en')).toEqual([]);
    expect(fixesOf('Its now famous founder visited.', 'en')).toEqual([]);
    expect(fixesOf('Its already high price rose further.', 'en')).toEqual([]);
    expect(fixesOf('its-the best', 'en')).toEqual([]);
  });
});

describe('your und you’re', () => {
  it('reports a "your" that no possessive can be followed by', () => {
    expect(fixesOf('Your going to like it.', 'en')).toEqual(["Your→You're"]);
    expect(fixesOf('Your not late.', 'en')).toEqual(["Your→You're"]);
    expect(fixesOf('Your my friend.', 'en')).toEqual(["Your→You're"]);
  });

  it('leaves the possessive "your" alone', () => {
    expect(fixesOf('Your house is nice.', 'en')).toEqual([]);
    expect(fixesOf('This is your only chance.', 'en')).toEqual([]);
    expect(fixesOf('This is your very best.', 'en')).toEqual([]);
    expect(fixesOf('Raise your right hand.', 'en')).toEqual([]);
    // A gerund behind the possessive is a reading of its own.
    expect(fixesOf('This was your doing.', 'en')).toEqual([]);
    expect(fixesOf('Your being here matters.', 'en')).toEqual([]);
    expect(fixesOf('Your then boss agreed.', 'en')).toEqual([]);
    expect(fixesOf('Your already high price rose.', 'en')).toEqual([]);
  });
});

describe('their und there', () => {
  it('reports a "their" in front of a finite verb', () => {
    expect(fixesOf('Their was a problem.', 'en')).toEqual(['Their→There']);
    expect(fixesOf('Their seems to be a way.', 'en')).toEqual(['Their→There']);
    expect(fixesOf('Their should be a rule.', 'en')).toEqual(['Their→There']);
  });

  it('leaves the possessive "their" alone', () => {
    expect(fixesOf('Their house is nice.', 'en')).toEqual([]);
    expect(fixesOf('They got their will.', 'en')).toEqual([]);
    expect(fixesOf('They kept their looks.', 'en')).toEqual([]);
    expect(fixesOf('They know their needs.', 'en')).toEqual([]);
  });

  it('lets the phrase rule keep the context it already covers', () => {
    // "their is" and "their are" are phrases of the lexicon and stay phrases.
    const issues = issuesOf('Their is a problem.', 'en');
    expect(issues).toHaveLength(1);
    expect(issues[0].kind).toBe('phrase');
    expect(issues[0].replacement).toBe('There is');
  });
});

describe('then und than', () => {
  it('reports a "then" behind a comparative', () => {
    expect(fixesOf('It costs more then ten euros.', 'en')).toEqual(['then→than']);
    expect(fixesOf('This one is better then that one.', 'en')).toEqual(['then→than']);
    expect(fixesOf('It is rather then a rule.', 'en')).toEqual(['then→than']);
  });

  it('leaves the adverb "then" alone', () => {
    expect(fixesOf('Then the next step follows.', 'en')).toEqual([]);
    expect(fixesOf('First this, then that.', 'en')).toEqual([]);
    expect(fixesOf('It costs more, then it stops.', 'en')).toEqual([]);
  });
});

describe('to und too', () => {
  it('reports a "to" behind a link verb in front of a word that cannot be a verb', () => {
    expect(fixesOf('It is to much for one day.', 'en')).toEqual(['to→too']);
    expect(fixesOf('It was to small for one page.', 'en')).toEqual(['to→too']);
    expect(fixesOf('It is to late for that.', 'en')).toEqual(['to→too']);
    expect(fixesOf('It is To Early.', 'en')).toEqual(['To→Too']);
    expect(fixesOf("It's to hot today.", 'en')).toEqual(['to→too']);
  });

  it('leaves every prepositional "to" alone', () => {
    // "to" + adjective is correct after a preposition of its own.
    expect(fixesOf('The delay was due to late delivery.', 'en')).toEqual([]);
    expect(fixesOf('The company owes its rise to high demand.', 'en')).toEqual([]);
    expect(fixesOf('The bid is subject to early approval.', 'en')).toEqual([]);
    expect(fixesOf('It does not amount to much.', 'en')).toEqual([]);
    expect(fixesOf('The result was to little avail.', 'en')).toEqual([]);
    expect(fixesOf('The offer appealed to many readers.', 'en')).toEqual([]);
    // The words that also intensify the adverb stay out of the guard: each of
    // them carries a prepositional or idiomatic reading of its own.
    expect(fixesOf('The way to good health is exercise.', 'en')).toEqual([]);
    expect(fixesOf('She gave it all to good causes.', 'en')).toEqual([]);
    expect(fixesOf('We got to Hot Springs late.', 'en')).toEqual([]);
    expect(fixesOf('She looks to good examples when she writes.', 'en')).toEqual([]);
    expect(fixesOf('That is way to much sugar.', 'en')).toEqual([]);
    expect(fixesOf('All to often we forget.', 'en')).toEqual([]);
  });

  it('leaves the infinitive "to" alone', () => {
    const infinitives = [
      'to long for a change',
      'to close the door',
      'to free the prisoner',
      'to light a candle',
      'to empty the box',
      'to clean the room',
      'to dry the dishes',
      'to slow down',
      'to fast for a day',
      'to near the shore',
      'to narrow the gap',
      'to quiet the crowd',
      'to smooth it out',
      'to dull the pain',
      'to wet the cloth',
      'to loose the arrows',
      'to thin the paint',
      'to rough it',
    ];
    for (const text of infinitives) {
      expect(fixesOf(text, 'en'), text).toEqual([]);
    }
  });

  it('leaves a preposition "to" alone', () => {
    expect(fixesOf('He went to the house.', 'en')).toEqual([]);
    expect(fixesOf('He has to do it.', 'en')).toEqual([]);
    expect(fixesOf('It is nothing to write home about.', 'en')).toEqual([]);
  });

  it('keeps the one reading of "to much" that is correct', () => {
    expect(fixesOf('The result is not up to much.', 'en')).toEqual([]);
  });
});

describe('the findings of the confusable rules', () => {
  it('marks the word itself and writes the other word in the case of the text', () => {
    const issues = issuesOf('Ich weiß, das es regnet.', 'de');
    expect(issues).toHaveLength(1);
    expect(issues[0].kind).toBe('confusable');
    expect(issues[0].text).toBe('das');
    expect(issues[0].replacement).toBe('dass');
    expect(docOf(['Ich weiß, das es regnet.']).textBetween(issues[0].from, issues[0].to)).toBe(
      'das',
    );
  });

  it('keeps quiet about a rule the writer ignored', () => {
    const text = 'Ich weiß, das es regnet und das sie kommt.';
    expect(issuesOf(text, 'de')).toHaveLength(2);
    expect(issuesOf(text, 'de', ['das es'])).toHaveLength(1);
    expect(issuesOf(text, 'de', ['das es', 'das sie'])).toEqual([]);
  });

  it('never reports a word twice', () => {
    const issues = issuesOf('Ihr seit to much.', 'de');
    expect(issues.map((issue) => issue.kind)).toEqual(['confusable']);
    // A confusable and a repetition in one sentence stay two findings.
    const mixed = issuesOf('Das es es regnet.', 'de');
    expect(mixed.map((issue) => issue.kind).sort()).toEqual(['confusable', 'repeated']);
  });

  it('lists the findings in document order and never more than the cap', () => {
    const text = 'das es und das sie und das wir und das ich';
    const issues = issuesOf(text, 'de');
    expect(issues).toHaveLength(4);
    expect(issues.map((issue) => issue.from)).toEqual(
      [...issues.map((issue) => issue.from)].sort((a, b) => a - b),
    );
    expect(issues.length).toBeLessThanOrEqual(MAX_PROOF_ISSUES);
  });

  it('checks nothing while the proofing is switched off', () => {
    expect(
      collectProofIssues(docOf(['Ich weiß, das es regnet.']), {
        language: null,
        ignored: new Set(),
      }),
    ).toEqual([]);
  });
});
