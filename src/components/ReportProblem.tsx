import { useId, useState } from 'react';
import { MAX_NOTE, waitText } from '../engine/problemReport';

interface ReportProblemProps {
  /** Milliseconds until this tab may send again (B3). */
  wait: () => number;
  /** Sends the report with the note; false when it did not go. */
  onSend: (note: string) => Promise<boolean>;
}

type Step = 'closed' | 'open' | 'sending' | 'sent' | 'failed';

/**
 * "Report a problem" (PROJ-242 PR 2, criteria B1 and B3,
 * docs/decisions/tracing.md). On the final screen and under any error notice.
 * One press opens an optional note; Send files the room, phase, build, device
 * and the last error with it. The note is optional because the context is the
 * report: a player who just presses Send has still said something is wrong.
 *
 * Quiet by design: a ghost button at the foot of the screen, never a prompt.
 */
export function ReportProblem({ wait, onSend }: ReportProblemProps) {
  const [step, setStep] = useState<Step>('closed');
  const [note, setNote] = useState('');
  const noteId = useId();

  if (step === 'sent') {
    return <p className="report-problem muted hint" role="status">Sent. Thanks for saying.</p>;
  }

  const waiting = wait();
  if (step === 'closed') {
    return (
      <div className="report-problem">
        {waiting > 0 ? (
          <p className="muted hint">Report sent. You can send another {waitText(waiting)}.</p>
        ) : (
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setStep('open')}>
            Report a problem
          </button>
        )}
      </div>
    );
  }

  const send = async () => {
    setStep('sending');
    setStep((await onSend(note)) ? 'sent' : 'failed');
  };

  return (
    <form
      className="report-problem report-problem--open stack"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label className="field" htmlFor={noteId}>
        <span className="field__label">What went wrong? (optional)</span>
        <textarea
          id={noteId}
          className="input"
          rows={2}
          maxLength={MAX_NOTE}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <p className="muted hint">
        Sends the room, the screen you are on, your device type and the last error with it. Not your name.
      </p>
      {step === 'failed' ? <p className="notice">That did not send. Try again in a moment.</p> : null}
      <div className="btn-row">
        <button type="submit" className="btn btn--small" disabled={step === 'sending'}>
          {step === 'sending' ? 'Sending…' : 'Send'}
        </button>
        <button type="button" className="btn btn--ghost btn--small" onClick={() => setStep('closed')}>
          Cancel
        </button>
      </div>
    </form>
  );
}
