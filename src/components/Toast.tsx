import { useEffect, useState } from 'react';
import { ed } from '../state/editor';
import { useEd } from '../state/hooks';

export function Toast() {
  const id = useEd(() => ed.ui.toast?.id ?? 0);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!id) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 2600);
    return () => clearTimeout(t);
  }, [id]);
  return <div id="toast" className={show ? 'show' : ''} role="status" aria-live="polite">{ed.ui.toast?.msg}</div>;
}
