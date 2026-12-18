import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ReportProblem } from './ReportProblem';

/** "Report a problem" (PROJ-242 PR 2, B1, B3): open, note, send, and the ten-minute wait. */

afterEach(cleanup);

async function openAndSend(onSend: (note: string) => Promise<boolean>, note: string) {
  const view = render(<ReportProblem wait={() => 0} onSend={onSend} />);
  fireEvent.click(view.getByRole('button', { name: 'Report a problem' }));
  fireEvent.change(view.getByLabelText(/what went wrong/i), { target: { value: note } });
  await act(async () => {
    fireEvent.click(view.getByRole('button', { name: 'Send' }));
  });
  return view;
}

describe('ReportProblem', () => {
  test('sends the note and says it went', async () => {
    const onSend = vi.fn(async () => true);
    const view = await openAndSend(onSend, 'Scores froze on question 4');
    expect(onSend).toHaveBeenCalledWith('Scores froze on question 4');
    expect(view.getByRole('status').textContent).toMatch(/sent/i);
  });

  test('a refusal says so and keeps the form to try again', async () => {
    const view = await openAndSend(async () => false, '');
    expect(view.container.querySelector('.notice')?.textContent).toMatch(/did not send/i);
    expect(view.getByRole('button', { name: 'Send' })).toBeTruthy();
  });

  test('the note stops at 200 characters', () => {
    const view = render(<ReportProblem wait={() => 0} onSend={async () => true} />);
    fireEvent.click(view.getByRole('button', { name: 'Report a problem' }));
    expect(view.getByLabelText(/what went wrong/i).getAttribute('maxlength')).toBe('200');
  });

  test('inside the ten minutes there is no button, only when the next one may go', () => {
    const view = render(<ReportProblem wait={() => 7 * 60_000} onSend={async () => true} />);
    expect(view.queryByRole('button', { name: 'Report a problem' })).toBeNull();
    expect(view.container.textContent).toContain('You can send another in 7 minutes');
  });
});
