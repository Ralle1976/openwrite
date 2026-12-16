import React from 'react';
import { Play } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import {
  HELP_WALKTHROUGHS,
  WALKTHROUGH_FORMAT,
  WALKTHROUGH_LANGUAGE,
  walkthroughDuration,
  walkthroughFiles,
  walkthroughStepStart,
} from '../../core/helpContent.mjs';
import type { HelpWalkthrough } from '../../core/helpContent.mjs';
import { inlineSpans } from '../../core/helpInline.mjs';
import { Rich } from './Rich';

/**
 * Starts a film that was just given its source: from its beginning, or at
 * the step of a chapter. A film that rests on its poster knows its length
 * only once the source is on its way, so the time waits for that. A browser
 * that refuses to play leaves the reader the text of the chapter.
 */
function playFilm(film: HTMLVideoElement, step: number | null) {
  if (step !== null) {
    const seek = () => {
      film.currentTime = walkthroughStepStart(step);
    };
    if (film.readyState > 0) seek();
    else film.addEventListener('loadedmetadata', seek, { once: true });
  }
  film.play().catch(() => {});
}

/**
 * Sets the captions a film draws to the ones of the time it is at: Chromium
 * keeps the caption a seek sets out from on the film, beside the one of the
 * step the film lands in, for as long as that step lasts. A track that
 * leaves the film and comes back is drawn anew.
 */
function showCaptionsOfNow(film: HTMLVideoElement) {
  for (const track of film.textTracks) {
    if (track.mode !== 'showing') continue;
    track.mode = 'hidden';
    track.mode = 'showing';
  }
}

/**
 * One walkthrough: its film, and its chapters, each a button that starts the
 * film where its step begins.
 *
 * A film rests on its poster without a source and without the browser's own
 * controls. Either hands the browser a film it is told not to load yet
 * (`preload="none"`), and the browser answers with a turning ring over the
 * poster for a second. The button on the poster gives the film its source
 * when the reader wants it; from then on the browser's controls are on it.
 */
const FilmCard: React.FC<{ walkthrough: HelpWalkthrough }> = ({ walkthrough }) => {
  const { t, tWith, locale } = useI18n();
  const lang = locale as 'de' | 'en';
  const film = React.useRef<HTMLVideoElement>(null);
  // The last thing the reader asked of the film: `null` is from its beginning.
  const [ask, setAsk] = React.useState<{ step: number | null } | null>(null);
  const text = walkthrough[lang];
  const files = walkthroughFiles(walkthrough.id);

  // The source is in the page after the render that follows the ask: then is the time to play.
  React.useEffect(() => {
    if (!ask || !film.current) return;
    playFilm(film.current, ask.step);
    // The button on the poster is gone once it was used: the film takes its place for the keyboard.
    if (ask.step === null) film.current.focus();
  }, [ask]);

  return (
    <article
      role="listitem"
      className="ow-help-video-card"
      aria-labelledby={`video-${walkthrough.id}-title`}
    >
      <div className="ow-help-film">
        <video
          ref={film}
          controls={ask !== null}
          muted
          preload="none"
          width={WALKTHROUGH_FORMAT.width}
          height={WALKTHROUGH_FORMAT.height}
          poster={files.poster}
          aria-label={text.title}
          onSeeked={(event) => showCaptionsOfNow(event.currentTarget)}
        >
          {ask !== null && <source src={files.video} type="video/mp4" />}
          <track
            kind="captions"
            src={files.captions}
            srcLang="de"
            label="Deutsch"
            default={locale === 'de'}
          />
          <track
            kind="captions"
            src={files.captionsEn}
            srcLang="en"
            label="English"
            default={locale !== 'de'}
          />
        </video>
        {ask === null && (
          <button
            type="button"
            className="ow-help-play"
            aria-label={tWith('help.playFilm', { title: text.title })}
            onClick={() => setAsk({ step: null })}
          >
            <Play size={20} aria-hidden="true" fill="currentColor" strokeWidth={0} />
          </button>
        )}
      </div>
      <h3 id={`video-${walkthrough.id}-title`}>{text.title}</h3>
      <p className="ow-help-film-meta">
        {tWith('help.silentFilm', { seconds: String(walkthroughDuration(walkthrough)) })}
        {' · '}
        {/* Full screen shows a film's text on a large display alone. shortcut: one wording for every
            viewport; a phone that opens a film in full screen is due a note that points at the chapters. */}
        {t('help.fullScreen')}
        {/* The captions speak the language of the page; the app on the film does not. */}
        {lang !== WALKTHROUGH_LANGUAGE && ` · ${t('help.filmLanguage')}`}
      </p>
      <p className="ow-help-video-summary">{text.summary}</p>
      <details className="ow-help-details">
        <summary>{t('help.chapters')}</summary>
        <ol className="ow-help-chapters">
          {walkthrough.steps.map((step, i: number) => (
            <li key={i}>
              <button
                type="button"
                className="ow-help-chapter"
                // The glyph that tells a seeing reader what the row does is hidden to a screen reader.
                aria-label={tWith('help.playChapter', {
                  step: inlineSpans(step[lang]).map((span) => span.text).join(''),
                })}
                onClick={() => setAsk({ step: i })}
              >
                <Play size={10} aria-hidden="true" fill="currentColor" strokeWidth={0} />
                <span>
                  <Rich text={step[lang]} />
                </span>
              </button>
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
};

/**
 * The walkthrough films. Each is a silent film of the German app's own
 * screens, with captions in both languages; a page in another language says
 * so under the film. The chapters below a film repeat its captions and start
 * the film where their step begins.
 */
export const VideosTab: React.FC = () => (
  <div className="ow-help-tab-content">
    <div className="ow-help-videos" role="list">
      {HELP_WALKTHROUGHS.map((walkthrough: HelpWalkthrough) => (
        <FilmCard key={walkthrough.id} walkthrough={walkthrough} />
      ))}
    </div>
  </div>
);
