import { describe, expect, it } from 'vitest';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import {
  normalizeLocalePreference,
  readBuildEnv,
  resolveInitialLocale,
} from '../src/i18n/env';
import { interpolate } from '../src/i18n/context';
import { TEMPLATE_KEYS } from '../src/i18n/templateKeys';
import type { TranslationKey } from '../src/i18n/types';
import { DOCUMENT_TEMPLATES } from '../src/core/templates';

const enKeys = Object.keys(en).sort() as TranslationKey[];
const deKeys = Object.keys(de).sort() as TranslationKey[];

/** Collect the `{name}` placeholders a translation uses. */
function placeholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
}

describe('i18n dictionaries', () => {
  it('exposes the same keys in English and German', () => {
    expect(deKeys).toEqual(enKeys);
  });

  it('has no empty translation', () => {
    for (const key of enKeys) {
      expect(en[key], `en.${key}`).not.toBe('');
      expect(en[key], `en.${key}`).toBe(en[key].trim());
      expect(de[key], `de.${key}`).not.toBe('');
      expect(de[key], `de.${key}`).toBe(de[key].trim());
    }
  });

  it('uses the same placeholders in both locales', () => {
    for (const key of enKeys) {
      expect(placeholders(de[key]), `de.${key}`).toEqual(placeholders(en[key]));
    }
  });

  it('leaves no braces behind once the placeholders are filled', () => {
    // The interpolation knows `{name}` alone; a plural written in ICU syntax
    // once reached the status bar as its raw expression. The placeholder of a
    // mail merge is spelled `{{name}}` and is text the help shows on purpose.
    const unfilled = (text: string) => text.replace(/\{\{\w+\}\}/g, '').replace(/\{\w+\}/g, '');
    for (const key of enKeys) {
      expect(unfilled(en[key]), `en.${key}`).not.toMatch(/[{}]/);
      expect(unfilled(de[key]), `de.${key}`).not.toMatch(/[{}]/);
    }
  });

  it('keeps the English wording that existing proofs select by', () => {
    // scripts/visual-proof.mjs locates these elements by their English text.
    expect(en['topbar.findTitle']).toBe('Find & Replace (Ctrl+F / Ctrl+H)');
    expect(en['topbar.newTitle']).toBe('New Document from Template');
    expect(en['topbar.pageSetupTitle']).toBe('Page Setup (Paper, Margins, Header & Footer)');
    expect(en['topbar.toggleCommentsTitle']).toBe('Toggle Margin Notes');
    expect(en['topbar.exportHtmlTitle']).toBe('Export Standalone HTML (.html)');
    expect(en['topbar.exportOdtTitle']).toBe('Export OpenDocument Text (.odt)');
    expect(en['pageSetup.closeLabel']).toBe('Close Page Setup');
    expect(en['pageSetup.done']).toBe('Done');
    expect(en['templates.use']).toBe('Use Template');
    expect(en['templates.technicalSpec.name']).toBe('Technical Specification');
  });

  it('translates every template label', () => {
    for (const template of DOCUMENT_TEMPLATES) {
      const keys = TEMPLATE_KEYS[template.id];
      // English keeps the catalog wording so the visual proof can still
      // select a template card by its visible name.
      expect(en[keys.name]).toBe(template.name);
      expect(en[keys.category]).toBe(template.category);
      expect(en[keys.description]).toBe(template.description);
      expect(de[keys.name]).not.toBe(en[keys.name]);
      expect(de[keys.category]).not.toBe(en[keys.category]);
      expect(de[keys.description]).not.toBe(en[keys.description]);
    }
  });
});

describe('locale resolution', () => {
  it('normalizes the requested locale', () => {
    expect(normalizeLocalePreference('de')).toBe('de');
    expect(normalizeLocalePreference('EN')).toBe('en');
    expect(normalizeLocalePreference('de-DE')).toBe('auto');
    expect(normalizeLocalePreference(undefined)).toBe('auto');
    expect(normalizeLocalePreference('  ')).toBe('auto');
  });

  it('follows the browser language in auto mode', () => {
    expect(resolveInitialLocale('auto', 'de')).toBe('de');
    expect(resolveInitialLocale('auto', 'de-DE')).toBe('de');
    expect(resolveInitialLocale('auto', 'de-CH')).toBe('de');
    expect(resolveInitialLocale('auto', 'en-US')).toBe('en');
    expect(resolveInitialLocale('auto', 'fr-FR')).toBe('en');
    expect(resolveInitialLocale('auto', '')).toBe('en');
  });

  it('pins the locale when the build requests it', () => {
    expect(resolveInitialLocale('de', 'en-US')).toBe('de');
    expect(resolveInitialLocale('en', 'de-DE')).toBe('en');
  });
});

describe('build environment', () => {
  it('hides the legal links unless the build injects a URL', () => {
    const env = readBuildEnv();
    expect(env.legalImprintUrl).toBe('');
    expect(env.legalPrivacyUrl).toBe('');
    expect(env.hubUrl).toBe('');
    expect(env.defaultLocale).toBe('auto');
  });
});

describe('interpolation', () => {
  it('replaces known placeholders and keeps unknown ones', () => {
    expect(interpolate('Created from {name}', { name: 'Blank Document' })).toBe(
      'Created from Blank Document',
    );
    expect(interpolate('{count} of {total}', { count: 2, total: 5 })).toBe('2 of 5');
    expect(interpolate('Created from {name}')).toBe('Created from {name}');
    expect(interpolate('Created from {name}', { other: 'x' })).toBe('Created from {name}');
  });
});
