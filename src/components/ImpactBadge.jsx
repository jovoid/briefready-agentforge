import { SignalHigh, SignalLow, SignalMedium } from 'lucide-react';

/** Outlined and in brand blue, so it is not mistaken for a finding status. */
const TIERS = {
  high: { label: 'High impact', Icon: SignalHigh, look: 'border-brand bg-brand text-white' },
  medium: { label: 'Medium impact', Icon: SignalMedium, look: 'border-brand/50 bg-white text-brand' },
  standard: { label: 'Standard impact', Icon: SignalLow, look: 'border-line bg-white text-soft' },
};

export default function ImpactBadge({ tier }) {
  const { label, Icon, look } = TIERS[tier];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-px text-[13px] font-semibold ${look}`}>
      <Icon size={15} strokeWidth={2.5} aria-hidden="true" />
      {label}
    </span>
  );
}
