import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AnswerLamps } from './AnswerLamps';

describe('AnswerLamps (W3, AC6)', () => {
  it('lights whoever the lamps say has answered, with no answer in hand', () => {
    const players = {
      ann: { name: 'Ann', joinedAt: 1 },
      bob: { name: 'Bob', joinedAt: 2 },
      cat: { name: 'Cat', joinedAt: 3 },
    };
    const { container } = render(
      <AnswerLamps players={players} lit={new Set(['bob', 'cat'])} youUid="ann" />,
    );
    const lit = [...container.querySelectorAll('.lamp--in')].map((lamp) => lamp.textContent);
    expect(lit).toEqual(['Bob', 'Cat']);
    expect(screen.getByText('2 of 3 answered')).toBeInTheDocument();
  });
});

describe('AnswerLamps: the quizmaster boots a seat (15 Dec 2026)', () => {
  const players = {
    ann: { name: 'Ann', joinedAt: 1 },
    bob: { name: 'Bob', joinedAt: 2 },
    cat: { name: 'Cat', joinedAt: 3 },
  };

  it('asks first, and boots on the second tap', () => {
    const onBoot = vi.fn();
    render(<AnswerLamps players={players} lit={new Set(['bob'])} youUid="ann" onBoot={onBoot} />);
    fireEvent.click(screen.getByRole('button', { name: 'Boot Cat' }));
    expect(onBoot).not.toHaveBeenCalled();
    expect(screen.getByText('Boot Cat?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Boot Cat: tap again/ }));
    expect(onBoot).toHaveBeenCalledWith('cat', true);
  });

  it('never offers to boot the quizmaster or anybody who has answered', () => {
    render(<AnswerLamps players={players} lit={new Set(['bob'])} youUid="ann" onBoot={vi.fn()} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Boot Cat']);
  });

  it('a booted seat taps back in at once', () => {
    const onBoot = vi.fn();
    render(<AnswerLamps players={players} lit={new Set()} youUid="ann" benched={{ cat: true }} onBoot={onBoot} />);
    fireEvent.click(screen.getByRole('button', { name: /Bring Cat back/ }));
    expect(onBoot).toHaveBeenCalledWith('cat', false);
    expect(screen.getByText('0 of 3 answered, 1 booted')).toBeInTheDocument();
  });

  it('is a row of labels on a player’s screen, the boot shown but not offered', () => {
    const { container } = render(
      <AnswerLamps players={players} lit={new Set()} youUid="bob" benched={{ cat: true }} />,
    );
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect([...container.querySelectorAll('.lamp--out')].map((lamp) => lamp.textContent)).toEqual(['Cat']);
  });
});
