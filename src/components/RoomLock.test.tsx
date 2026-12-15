import { cleanup, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { RoomLock } from './RoomLock';

afterEach(cleanup);

describe('RoomLock', () => {
  test('an open room says so, and pressing locks it', async () => {
    // #given the room open, as every room starts (D39)
    const onChange = vi.fn();
    render(<RoomLock locked={false} onChange={onChange} />);
    expect(screen.getByRole('status')).toHaveTextContent('Room open: anyone with the code can join.');

    // #when the quizmaster presses the button
    await userEvent.click(screen.getByRole('button', { name: 'Lock the room' }));

    // #then the room is asked to lock
    expect(onChange).toHaveBeenCalledWith(true);
  });

  test('a locked room says who it keeps out, and pressing opens it', async () => {
    // #given the room locked
    const onChange = vi.fn();
    render(<RoomLock locked onChange={onChange} />);
    expect(screen.getByRole('status')).toHaveTextContent('Room locked: nobody new can join.');
    expect(screen.getByRole('button', { name: 'Unlock' })).toHaveAttribute('aria-pressed', 'true');

    // #when the quizmaster presses it
    await userEvent.click(screen.getByRole('button', { name: 'Unlock' }));

    // #then the room is asked to open
    expect(onChange).toHaveBeenCalledWith(false);
  });
});
