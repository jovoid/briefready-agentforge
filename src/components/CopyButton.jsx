import { useEffect, useRef, useState } from 'react';
import { Check, Copy, TriangleAlert } from 'lucide-react';
import { copyText } from '../state/copyText.js';

export default function CopyButton({ label, getText, disabled = false }) {
  const [result, setResult] = useState(null);
  const timer = useRef(0);
  const busy = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    if (busy.current) return;
    busy.current = true;
    clearTimeout(timer.current);
    setResult(null);
    const ok = await copyText(getText());
    busy.current = false;
    setResult(ok ? 'done' : 'failed');
    timer.current = setTimeout(() => setResult(null), ok ? 4000 : 10000);
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" className="btn btn-primary" disabled={disabled} onClick={copy}><Copy size={16} aria-hidden="true" /> {label}</button>
      <span role="status" className="text-sm font-medium">
        {result === 'done' && <span className="inline-flex items-center gap-1.5 text-confirmed"><Check size={16} aria-hidden="true" /> Copied</span>}
        {result === 'failed' && <span className="inline-flex items-center gap-1.5 text-missing"><TriangleAlert size={16} aria-hidden="true" /> Copy failed. Select the text and copy it yourself.</span>}
      </span>
    </div>
  );
}
