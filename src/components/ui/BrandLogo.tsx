import React, { useEffect, useState } from 'react';
import { HeartHandshake } from 'lucide-react';
import { isSafeLogoUrl } from '../../lib/branding';

type BrandLogoSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<BrandLogoSize, { box: string; img: string; icon: string }> = {
  sm: { box: 'h-8 w-8 rounded-lg', img: 'h-8 w-auto max-w-[96px]', icon: 'h-4 w-4' },
  md: { box: 'h-10 w-10 rounded-xl', img: 'h-10 w-auto max-w-[128px]', icon: 'h-5 w-5' },
  lg: { box: 'h-14 w-14 rounded-2xl', img: 'h-14 w-auto max-w-[180px]', icon: 'h-7 w-7' },
  xl: { box: 'h-20 w-20 rounded-2xl', img: 'h-20 w-auto max-w-[240px]', icon: 'h-9 w-9' },
};

export function BrandLogo({
  logoUrl,
  alt,
  size = 'md',
  allowBlob = false,
  className = '',
}: {
  logoUrl: string | null | undefined;
  alt: string;
  size?: BrandLogoSize;
  allowBlob?: boolean;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    setFailedUrl(null);
  }, [logoUrl]);

  const safe = isSafeLogoUrl(logoUrl, allowBlob);
  const showImage = safe && logoUrl !== failedUrl;
  const dims = SIZE_CLASSES[size];

  if (showImage && logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={alt}
        onError={() => setFailedUrl(logoUrl)}
        className={`object-contain shrink-0 select-none ${dims.img} ${className}`}
      />
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-brand-primary-soft text-brand-primary ${dims.box} ${className}`}
      aria-label={alt}
      role="img"
    >
      <HeartHandshake className={dims.icon} aria-hidden="true" />
    </span>
  );
}
