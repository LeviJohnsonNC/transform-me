import React from 'react';
import { Timer, Plus, SkipForward, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatCountdown } from '@/lib/restTimer';

interface Props {
  deadline: number | null;
  remaining: number;
  nextExercise?: string;
  disabled?: boolean;
  onExtend: () => void;
  onClear: () => void;
}

export const RestTimerPanel: React.FC<Props> = ({ deadline, remaining, nextExercise, disabled, onExtend, onClear }) => {
  if (deadline === null) return null;
  const done = remaining === 0;
  return <Card className="surface rounded-[3px] border-cyan/40 p-4 space-y-3">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="font-display text-xs tracking-widest text-cyan flex items-center gap-2">
          {done ? <CheckCircle2 size={16} /> : <Timer size={16} />} {done ? 'REST COMPLETE' : 'REST TIMER'}
        </p>
        {nextExercise && <p className="text-sm text-muted-foreground mt-1 truncate">Next: {nextExercise}</p>}
      </div>
      <div role="timer" aria-label="Rest time remaining" className="font-display text-3xl sm:text-4xl font-bold tabular text-cyan leading-none">{formatCountdown(remaining)}</div>
    </div>
    {done && <p role="status" className="text-sm">Ready when you are.</p>}
    <div className="flex gap-2">
      <Button variant="outline" disabled={disabled} className="flex-1 min-w-0 min-h-11" onClick={onExtend}><Plus size={15} className="mr-1" />30 sec</Button>
      <Button disabled={disabled} className="flex-1 min-w-0 min-h-11 bg-cyan text-background hover:bg-cyan-soft" onClick={onClear}><SkipForward size={15} className="mr-1" />{done ? 'Continue' : 'Skip rest'}</Button>
    </div>
  </Card>;
};
