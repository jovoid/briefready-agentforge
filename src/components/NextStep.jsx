import { ArrowRight } from 'lucide-react';

/** Leads through the main journey: review, ask, brief, checklist. */
export default function NextStep({ children, onClick }) {
  return (
    <div className="border-t border-line pt-4">
      <button type="button" className="btn btn-quiet" onClick={onClick}>{children} <ArrowRight size={16} aria-hidden="true" /></button>
    </div>
  );
}
