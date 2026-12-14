import React, { useState } from 'react';
import { markTourSeen } from '../core/onboarding';
import { useI18n } from '../i18n/context';
import type { TranslationKey } from '../i18n/types';
import { SuiteModal } from './SuiteModal';

interface TourModalProps {
  onClose: () => void;
}

const TOUR_STEPS: { title: TranslationKey; body: TranslationKey }[] = [
  { title: 'tour.step1Title', body: 'tour.step1Body' },
  { title: 'tour.step2Title', body: 'tour.step2Body' },
  { title: 'tour.step3Title', body: 'tour.step3Body' },
];

/**
 * Skippable three-step introduction shown once per device.
 *
 * Every exit path — skip, close, escape or the last step — marks the tour as
 * seen, so it never blocks the editor a second time.
 */
export const TourModal: React.FC<TourModalProps> = ({ onClose }) => {
  const { t, tWith } = useI18n();
  const [step, setStep] = useState(0);
  const total = TOUR_STEPS.length;
  const isLastStep = step === total - 1;
  const current = TOUR_STEPS[step];

  const finish = () => {
    markTourSeen();
    onClose();
  };

  return (
    <SuiteModal
      title={t('tour.title')}
      titleId="ow-tour-title"
      closeLabel={t('tour.closeLabel')}
      dialogClassName="ow-modal-tour"
      footerClassName="ow-modal-footer-split"
      onClose={finish}
      footer={
        <>
          <button type="button" className="ow-btn" onClick={finish}>
            {t('tour.skip')}
          </button>
          <div className="ow-modal-footer-actions">
            {step > 0 && (
              <button
                type="button"
                className="ow-btn"
                onClick={() => setStep((prev) => Math.max(prev - 1, 0))}
              >
                {t('tour.back')}
              </button>
            )}
            {isLastStep ? (
              <button type="button" className="ow-btn ow-btn-primary" onClick={finish}>
                {t('tour.done')}
              </button>
            ) : (
              <button
                type="button"
                className="ow-btn ow-btn-primary"
                onClick={() => setStep((prev) => Math.min(prev + 1, total - 1))}
              >
                {t('tour.next')}
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="ow-tour-progress">
        {TOUR_STEPS.map((_, index) => (
          <span
            key={index}
            className={`ow-tour-dot ${index === step ? 'is-active' : ''}`}
            aria-hidden="true"
          />
        ))}
        <span className="ow-tour-step-label">{tWith('tour.step', { current: step + 1, total })}</span>
      </div>

      <h3 className="ow-tour-title">{t(current.title)}</h3>
      <p className="ow-tour-body">{t(current.body)}</p>
    </SuiteModal>
  );
};
