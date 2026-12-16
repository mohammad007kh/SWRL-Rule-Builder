import { h, render } from 'preact';
import { describe, expect, it } from 'vitest';
import { Rich } from '../src/ui/Rich';

function html(text: string): HTMLElement {
  const root = document.createElement('div');
  render(h(Rich, { text }), root);
  return root;
}

describe('Rich', () => {
  it('keeps an English bracketed phrase together, with bold still working inside it', () => {
    const root = html('Load it at the top (on a phone: in the **⋯** menu).');
    const phrase = root.querySelector('bdi[dir="ltr"]');
    expect(phrase?.textContent).toBe('(on a phone: in the ⋯ menu)');
    expect(phrase?.querySelector('b')?.textContent).toBe('⋯');
    expect(root.textContent).not.toContain('**');
  });

  it('shows bold and code outside brackets as before', () => {
    const root = html('Press **Load** to open `a.owl`.');
    expect(root.querySelector('b')?.textContent).toBe('Load');
    expect(root.querySelector('code')?.textContent).toBe('a.owl');
  });

  it('leaves a bracket without marks as one plain left-to-right piece', () => {
    const root = html('Classes (Object properties, OTP) 6');
    expect(root.querySelector('bdi')?.textContent).toBe('(Object properties, OTP)');
    expect(root.querySelector('bdi b')).toBeNull();
  });
});
