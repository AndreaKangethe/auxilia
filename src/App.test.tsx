import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

afterEach(() => vi.restoreAllMocks());

describe('anonymous-first entry point', () => {
  it('renders the topic chooser immediately without creating a session', () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    render(<App />);

    expect(screen.getByRole('heading', { name: 'The next step, made clear.' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Or browse support topics' })).toBeTruthy();
    expect(screen.queryByText(/Starting your session/i)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens the static crisis route and shows emergency contacts without an API call', () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Urgent support/ }));

    const crisisContacts = within(screen.getByRole('region', { name: 'Emergency contacts' }));
    expect(crisisContacts.getByRole('link', { name: '999' }).getAttribute('href')).toBe('tel:999');
    expect(crisisContacts.getByRole('link', { name: '112' }).getAttribute('href')).toBe('tel:112');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the local classifier when AI is unavailable', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Share only what you are comfortable sharing/), {
      target: { value: 'I feel worried and anxious about exams.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suggest a topic' }));

    expect(screen.getByRole('heading', { name: 'Emotional distress' })).toBeTruthy();
    expect(screen.getByText(/You don't have to explain it perfectly/)).toBeTruthy();
  });

  it('completes a structured pathway without a session or network', () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Emotional distress/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    fireEvent.click(screen.getByRole('button', { name: 'I feel sad, low, or hopeless' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));

    expect(screen.getByRole('heading', { name: 'Your next step' })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
