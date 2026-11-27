import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { resolveCoverArtUrl } from '../constants/coverPresets';

interface CoverArtFrameProps {
  src?: string | null;
  title: string;
  author?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'full';
}

export function CoverArtFrame({
  src,
  title,
  author,
  className = '',
  size = 'md',
}: CoverArtFrameProps) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveCoverArtUrl(src);

  const safeTitle = typeof title === 'string' ? title : '';
  const initials = safeTitle
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const sizeClass =
    size === 'full'
      ? 'w-full'
      : size === 'sm'
        ? 'w-14'
        : size === 'lg'
          ? 'w-28 sm:w-32'
          : 'w-20 sm:w-24';

  return (
    <div
      className={`relative aspect-[3/4] shrink-0 overflow-hidden rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-gradient-to-br from-[#EFE9DC] to-[#DFD5C3] dark:from-[#22252B] dark:to-[#17191E] ${sizeClass} ${className}`}
    >
      {resolved && !failed ? (
        <img
          src={resolved}
          alt={`Cover art for ${title}`}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="sync"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-between p-2 text-center">
          <span className="text-[9px] font-medium uppercase tracking-widest text-[#78716C] dark:text-[#8E8A82]">
            GL:ITR
          </span>
          <div className="flex flex-col items-center gap-1">
            {initials ? (
              <span className="font-reading text-base font-semibold text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD]">
                {initials}
              </span>
            ) : (
              <BookOpen className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
            )}
          </div>
          <span className="line-clamp-2 w-full text-[9px] leading-tight text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
            {author || title}
          </span>
        </div>
      )}
    </div>
  );
}
