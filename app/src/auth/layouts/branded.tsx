import { Outlet } from 'react-router-dom';
import { toAbsoluteUrl } from '@/lib/helpers';
import { Card, CardContent } from '@/components/ui/card';
import { BrandBackground } from '@/components/common/brand-background';

export function BrandedLayout() {
  return (
    <div className="relative flex grow items-center justify-center p-6 lg:p-10">
      <BrandBackground />

      <Card className="relative z-10 w-full max-w-[400px] border-border shadow-2xl">
        <CardContent className="flex flex-col gap-6 p-6">
          <img
            src={toAbsoluteUrl('/awsb-wordmark.svg')}
            className="mx-auto h-auto w-[180px] max-w-full dark:invert"
            alt="AWSB"
          />
          <Outlet />
        </CardContent>
      </Card>
    </div>
  );
}
