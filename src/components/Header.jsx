import { LockKeyhole } from 'lucide-react';

export default function Header() {
  return (
    <header className="bg-brand text-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-xl font-bold tracking-tight">BriefReady</h1>
          <p className="text-sm text-white/85">No quote, no fact.</p>
        </div>
        <p className="flex items-center gap-2 text-sm text-white/85">
          <LockKeyhole size={15} aria-hidden="true" />
          Your text stays in this browser
        </p>
      </div>
    </header>
  );
}
