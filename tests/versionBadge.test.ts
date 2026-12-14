import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { formatBuildTooltip, formatVersionLabel, getBuildInfo } from '../src/core/buildInfo';
import { StatusBar } from '../src/components/StatusBar';
import { I18nProvider } from '../src/i18n/context';
import type { DocumentMetrics } from '../src/types/document';

const sample = { version: '1.2.3', sha: 'abc1234', date: '2026-12-05T10:30:00.000Z' };

const baseProps = {
  metrics: {
    words: 12,
    characters: 80,
    charactersNoSpaces: 68,
    paragraphs: 2,
    readingMinutes: 1,
    estimatedPages: 1,
  } satisfies DocumentMetrics,
  mode: 'write' as const,
  zoom: 100,
  onZoomChange: () => {},
  statusMessage: 'Saved locally',
};

describe('buildInfo formatting', () => {
  it('formats the version label as v<version> · <short sha>', () => {
    expect(formatVersionLabel(sample)).toBe('v1.2.3 · abc1234');
  });

  it('formats the tooltip with build date and commit', () => {
    expect(formatBuildTooltip(sample)).toBe('v1.2.3 · abc1234 — built 2026-12-05 10:30 UTC');
  });

  it('falls back to a development hint when no injectable date exists', () => {
    expect(formatBuildTooltip({ version: '1.2.3', sha: 'dev', date: '' })).toBe(
      'v1.2.3 · dev — built development build',
    );
  });

  it('keeps a non-parseable date verbatim', () => {
    expect(formatBuildTooltip({ version: '1.2.3', sha: 'abc1234', date: 'not-a-date' })).toBe(
      'v1.2.3 · abc1234 — built development build',
    );
  });
});

describe('getBuildInfo', () => {
  it('returns well-formed values in the current environment', () => {
    const info = getBuildInfo();
    expect(info.version).toMatch(/^(\d+\.\d+\.\d+|dev)$/);
    expect(info.sha).toMatch(/^([0-9a-f]{7}|dev)$/);
    expect(typeof info.date).toBe('string');
  });
});

describe('StatusBar version badge', () => {
  it('renders the badge on the right, after the status note, with a build-date tooltip', () => {
    const info = getBuildInfo();
    const html = renderToStaticMarkup(
      React.createElement(I18nProvider, null, React.createElement(StatusBar, baseProps)),
    );

    expect(html).toContain('ow-version-badge');
    expect(html).toContain(formatVersionLabel(info));
    expect(html).toContain(`title="${formatBuildTooltip(info)}`);
    expect(html).toContain(`aria-label="Version ${info.version}, build ${info.sha}"`);

    const noteIndex = html.indexOf('ow-status-note');
    const badgeIndex = html.indexOf('ow-version-badge');
    expect(noteIndex).toBeGreaterThan(-1);
    expect(badgeIndex).toBeGreaterThan(noteIndex);
  });

  it('keeps the badge after the zoom select (far right of the status bar)', () => {
    const html = renderToStaticMarkup(
      React.createElement(I18nProvider, null, React.createElement(StatusBar, baseProps)),
    );
    const selectIndex = html.indexOf('aria-label="Zoom"');
    const badgeIndex = html.indexOf('ow-version-badge');
    expect(selectIndex).toBeGreaterThan(-1);
    expect(badgeIndex).toBeGreaterThan(selectIndex);
  });
});
