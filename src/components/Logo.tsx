export function Logo({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden>
      <rect x="1" y="2" width="14" height="3" rx="0.5" />
      <rect x="1" y="6.5" width="14" height="3" rx="0.5" />
      <rect x="1" y="11" width="14" height="3" rx="0.5" />
    </svg>
  );
}
