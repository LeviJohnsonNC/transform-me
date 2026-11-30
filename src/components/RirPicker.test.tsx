// @vitest-environment jsdom
import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, describe, it, expect } from 'vitest';
import { RirPicker } from './RirPicker';
function Example() {
  const [value, setValue] = useState<number | null>(null);
  return <RirPicker value={value} onChange={setValue} />;
}
describe('optional reps in reserve', () => {
  afterEach(cleanup);
  it('selects zero and four-plus explicitly, and clears by tapping again', () => {
    render(<Example />);
    const zero = screen.getByRole('button', { name: 'No more reps' });
    const four = screen.getByRole('button', { name: 'Four or more reps' });
    expect(zero.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(zero);
    expect(zero.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(four);
    expect(zero.getAttribute('aria-pressed')).toBe('false');
    expect(four.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(four);
    expect(four.getAttribute('aria-pressed')).toBe('false');
  });
});
