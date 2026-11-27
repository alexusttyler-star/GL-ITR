import type { PageTurnDirection, ReaderLayoutMode } from '../../shared/types';

export type NavigationDiagramKind = ReaderLayoutMode | PageTurnDirection;

export function NavigationDiagram({
  kind,
  active = false,
}: {
  kind: NavigationDiagramKind;
  active?: boolean;
}) {
  const stroke = active ? 'currentColor' : 'currentColor';
  const mutedOpacity = active ? '0.45' : '0.32';

  if (kind === 'vertical') {
    return (
      <svg
        viewBox="0 0 48 34"
        className="h-8 w-12 shrink-0"
        fill="none"
        aria-hidden="true"
        data-testid="nav-diagram-vertical"
      >
        <rect x="3" y="2" width="42" height="30" rx="4" stroke={stroke} strokeWidth="1.4" opacity="0.4" />
        <line x1="8" y1="8" x2="31" y2="8" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" opacity={mutedOpacity} />
        <line x1="8" y1="13" x2="29" y2="13" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" opacity={mutedOpacity} />
        <line x1="8" y1="18" x2="26" y2="18" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" opacity={mutedOpacity} />
        <line x1="8" y1="24" x2="31" y2="24" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" opacity={mutedOpacity} />
        <path d="M38 9v15m0 0-3-3m3 3 3-3" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'infinite-scroll') {
    return (
      <svg
        viewBox="0 0 48 34"
        className="h-8 w-12 shrink-0"
        fill="none"
        aria-hidden="true"
        data-testid="nav-diagram-infinite-scroll"
      >
        <rect x="3" y="2" width="42" height="12" rx="3" stroke={stroke} strokeWidth="1.3" opacity="0.45" />
        <line x1="8" y1="8" x2="29" y2="8" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" opacity={mutedOpacity} />
        <line x1="7" y1="17" x2="31" y2="17" stroke={stroke} strokeWidth="1.3" strokeDasharray="2.5 2.5" opacity="0.7" />
        <rect x="3" y="20" width="42" height="12" rx="3" stroke={stroke} strokeWidth="1.3" opacity="0.75" />
        <line x1="8" y1="26" x2="27" y2="26" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" opacity={mutedOpacity} />
        <path d="M38 7v20m0 0-2.5-2.5M38 27l2.5-2.5" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'paginated') {
    return (
      <svg
        viewBox="0 0 48 34"
        className="h-8 w-12 shrink-0"
        fill="none"
        aria-hidden="true"
        data-testid="nav-diagram-paginated"
      >
        <rect x="3" y="3" width="19" height="28" rx="3" stroke={stroke} strokeWidth="1.4" opacity="0.65" />
        <rect x="26" y="3" width="19" height="28" rx="3" stroke={stroke} strokeWidth="1.4" />
        <line x1="7" y1="10" x2="18" y2="10" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity={mutedOpacity} />
        <line x1="7" y1="15" x2="17" y2="15" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity={mutedOpacity} />
        <line x1="30" y1="10" x2="41" y2="10" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity={mutedOpacity} />
        <line x1="30" y1="15" x2="40" y2="15" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity={mutedOpacity} />
        <path d="M19 24h10m0 0-2.5-2.5M29 24l-2.5 2.5" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'ltr') {
    return (
      <svg
        viewBox="0 0 48 34"
        className="h-8 w-12 shrink-0"
        fill="none"
        aria-hidden="true"
        data-testid="nav-diagram-ltr"
      >
        <rect x="4" y="4" width="17" height="26" rx="3" stroke={stroke} strokeWidth="1.3" opacity="0.45" />
        <rect x="27" y="4" width="17" height="26" rx="3" stroke={stroke} strokeWidth="1.5" />
        <path d="M13 17h21m0 0-4-3.5M34 17l-4 3.5" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'rtl') {
    return (
      <svg
        viewBox="0 0 48 34"
        className="h-8 w-12 shrink-0"
        fill="none"
        aria-hidden="true"
        data-testid="nav-diagram-rtl"
      >
        <rect x="4" y="4" width="17" height="26" rx="3" stroke={stroke} strokeWidth="1.5" />
        <rect x="27" y="4" width="17" height="26" rx="3" stroke={stroke} strokeWidth="1.3" opacity="0.45" />
        <path d="M35 17H14m0 0 4-3.5M14 17l4 3.5" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  // bottom-to-top
  return (
    <svg
      viewBox="0 0 48 34"
      className="h-8 w-12 shrink-0"
      fill="none"
      aria-hidden="true"
      data-testid="nav-diagram-bottom-to-top"
    >
      <rect x="6" y="3" width="36" height="28" rx="4" stroke={stroke} strokeWidth="1.4" opacity="0.55" />
      <line x1="12" y1="9" x2="36" y2="9" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" opacity={mutedOpacity} />
      <line x1="12" y1="14" x2="32" y2="14" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" opacity={mutedOpacity} />
      <path d="M24 27V15m0 0-4 4m4-4 4 4" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
