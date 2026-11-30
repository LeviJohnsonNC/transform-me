import React from 'react';
import { cn } from '@/lib/utils';

const choices = [
  { value: 0, label: 'No more reps' }, { value: 1, label: 'One more rep' },
  { value: 2, label: 'Two more reps' }, { value: 3, label: 'Three more reps' },
  { value: 4, label: 'Four or more reps' },
] as const;

export const RirPicker: React.FC<{
  value: number | null;
  onChange: (value: number | null) => void;
  disabled?: boolean;
}> = ({ value, onChange, disabled }) => (
  <fieldset disabled={disabled} className="min-w-0 space-y-1.5">
    <legend className="text-xs text-muted-foreground">Reps in reserve <span className="text-faint">(optional)</span></legend>
    <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Reps in reserve">
      {choices.map(choice => (
        <button type="button" key={choice.value} aria-label={choice.label} aria-pressed={value === choice.value}
          disabled={disabled} onClick={() => onChange(value === choice.value ? null : choice.value)}
          className={cn('min-h-11 min-w-0 rounded-md border font-display text-base font-bold touch-manipulation focus-visible:ring-2 focus-visible:ring-cyan disabled:opacity-50',
            value === choice.value ? 'bg-cyan text-background border-cyan' : 'border-border bg-background text-foreground')}>
          {choice.value === 4 ? '4+' : choice.value}
        </button>
      ))}
    </div>
    <p className="text-xs text-muted-foreground min-h-4">{value === null
      ? 'How many more clean reps could you have done?'
      : choices.find(c => c.value === value)?.label + ' possible. Tap again to clear.'}</p>
  </fieldset>
);
