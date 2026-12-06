import { Diamond } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AnimKey, Layer } from '../../core/types';
import { isHex, num } from '../../core/util';
import { ed } from '../../state/editor';
import { useFrameTime } from '../../state/hooks';

/*
 * History rule for every field: the first live change opens an undo step (ed.begin),
 * blur / pointer-up closes it (ed.end), so one gesture = one undo step.
 */

interface NumProps {
  label: string;
  value: number | undefined;
  onChange: (v: number) => void;
  mult?: number;
  dec?: number;
  step?: number;
  unit?: string;
  min?: number;
  max?: number;
  int?: boolean;
  /** apply only on commit (blur / Enter / end of scrub) */
  lazy?: boolean;
  disabled?: boolean;
  after?: ReactNode;
}

export function NumField({ label, value, onChange, mult = 1, dec = 2, step = 1, unit, min, max, int, lazy, disabled, after }: NumProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const toStore = (display: number) => {
    let v = display / mult;
    if (min != null) v = Math.max(v, min);
    if (max != null) v = Math.min(v, max);
    return int ? Math.round(v) : v;
  };
  const parse = (s: string) => {
    const n = parseFloat(s);
    return isFinite(n) ? toStore(n) : null;
  };
  const shown = draft ?? (value === undefined ? '' : String(num(value * mult, dec)));

  const commit = () => {
    if (draft !== null && lazy) {
      const v = parse(draft);
      if (v !== null) { ed.begin(); onChange(v); }
    }
    setDraft(null);
    ed.end();
  };

  const scrub = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (disabled || value === undefined) return;
    e.preventDefault();
    const el = e.currentTarget, x0 = e.clientX, start = value * mult;
    el.setPointerCapture(e.pointerId);
    let moved = false, last: number | null = null;
    ed.begin();
    const mv = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - x0) > 1) moved = true;
      const k = ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1;
      last = toStore(start + Math.round((ev.clientX - x0) / 2) * step * k);
      if (!lazy) onChange(last);
    };
    const up = () => {
      el.removeEventListener('pointermove', mv);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (moved && lazy && last !== null) onChange(last);
      ed.end();
      if (!moved) inputRef.current?.focus();
    };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <div className="fw">
      <span className="cap" data-scrub onPointerDown={scrub} title="Drag to scrub · Shift ×10 · Alt ×0.1">{label}</span>
      <div className="fld">
        <input
          ref={inputRef}
          type="number"
          step={step}
          value={shown}
          disabled={disabled}
          aria-label={label}
          onFocus={(e) => { setDraft(shown); e.target.select(); }}
          onChange={(e) => {
            setDraft(e.target.value);
            if (!lazy) {
              const v = parse(e.target.value);
              if (v !== null) { ed.begin(); onChange(v); }
            }
          }}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }}
        />
        {unit && <span className="u">{unit}</span>}
        {after}
      </div>
    </div>
  );
}

export function ColorField({ label, value, onChange, disabled, after }: { label: string; value: string | undefined; onChange: (v: string) => void; disabled?: boolean; after?: ReactNode }) {
  const [draft, setDraft] = useState<string | null>(null);
  const colorRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // the native "change" event fires when the colour picker closes: that ends the undo step
    const el = colorRef.current!, end = () => ed.end();
    el.addEventListener('change', end);
    return () => el.removeEventListener('change', end);
  }, []);
  const v = value ?? '#000000';
  return (
    <div className="fw">
      <span className="cap">{label}</span>
      <div className="fld">
        <input ref={colorRef} type="color" list="ms-palette" value={v} disabled={disabled} aria-label={`${label} colour`}
          onChange={(e) => { ed.begin(); onChange(e.target.value.toLowerCase()); }} onBlur={() => ed.end()} />
        <input type="text" className="hex" maxLength={7} spellCheck={false} disabled={disabled} aria-label={`${label} hex`}
          value={draft ?? v}
          onFocus={() => setDraft(v)}
          onChange={(e) => {
            setDraft(e.target.value);
            let s = e.target.value.trim();
            if (s[0] !== '#') s = '#' + s;
            if (isHex(s)) { ed.begin(); onChange(s.toLowerCase()); }
          }}
          onBlur={() => { setDraft(null); ed.end(); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />
        {after}
      </div>
    </div>
  );
}

export function SelectField<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="fw">
      <span className="cap">{label}</span>
      <div className="fld">
        <select value={String(value)} disabled={disabled} aria-label={label}
          onChange={(e) => {
            const opt = options.find(([o]) => String(o) === e.target.value);
            if (opt) ed.act(() => onChange(opt[0]));
          }}>
          {options.map(([o, l]) => <option key={String(o)} value={String(o)}>{l}</option>)}
        </select>
      </div>
    </div>
  );
}

export function TextField({ value, onChange, label, multiline, className, disabled, inputId }: { value: string; onChange: (v: string) => void; label: string; multiline?: boolean; className?: string; disabled?: boolean; inputId?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const props = {
    id: inputId,
    value: draft ?? value,
    disabled,
    spellCheck: false,
    'aria-label': label,
    className,
    onFocus: () => setDraft(value),
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setDraft(e.target.value); ed.begin(); onChange(e.target.value); },
    onBlur: () => { setDraft(null); ed.end(); },
  };
  return multiline ? <textarea rows={2} {...props} /> : <input type="text" {...props} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />;
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="chk">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => ed.act(() => onChange(e.target.checked))} /> {label}
    </label>
  );
}

/** ◆ toggle: filled when there is a key at the playhead, grey when the property is animated elsewhere. */
export function KeyButton({ L, p, compact }: { L: Layer; p: AnimKey; compact?: boolean }) {
  const t = useFrameTime();
  const tr = L.tracks[p];
  const on = !!ed.keyAt(tr, t), has = !!tr?.length;
  return (
    <button type="button" className={'kb' + (has ? ' has' : '') + (on ? ' on' : '') + (compact ? ' compact' : '')}
      title="Toggle keyframe at playhead" aria-label={`Toggle ${p} keyframe`} aria-pressed={on}
      disabled={L.locked} onClick={() => ed.toggleKey(L, p)}>
      <Diamond size={12} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
}

