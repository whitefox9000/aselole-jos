import { toAbsoluteUrl } from '@/lib/helpers';

/**
 * Full-page AWSB pattern backdrop, used by the sign-in screen and the public QR
 * spec sheet. Fixed and behind the content, with a scrim so the card on top
 * stays the brightest thing on screen rather than competing with the pattern.
 */
export function BrandBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
      <div
        className="size-full bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url('${toAbsoluteUrl('/bg.jpg')}')` }}
      />
      <div className="absolute inset-0 bg-slate-950/25 dark:bg-slate-950/65" />
    </div>
  );
}
