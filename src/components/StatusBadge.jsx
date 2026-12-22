import { CircleCheck, CircleDashed, CircleHelp } from 'lucide-react';

export const STATUS = {
  confirmed: { label: 'Confirmed', Icon: CircleCheck, badge: 'bg-confirmed-bg text-confirmed', edge: 'border-l-confirmed' },
  unclear: { label: 'Unclear', Icon: CircleHelp, badge: 'bg-unclear-bg text-unclear', edge: 'border-l-unclear' },
  missing: { label: 'Missing', Icon: CircleDashed, badge: 'bg-missing-bg text-missing', edge: 'border-l-missing' },
};

export default function StatusBadge({ status }) {
  const { label, Icon, badge } = STATUS[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded px-2 py-0.5 text-[13px] font-semibold ${badge}`}>
      <Icon size={14} aria-hidden="true" />
      {label}
    </span>
  );
}
