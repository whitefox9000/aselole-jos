import { ChevronFirst } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toAbsoluteUrl } from '@/lib/helpers';
import { cn } from '@/lib/utils';
import { useSettings } from '@/providers/settings-provider';
import { Button } from '@/components/ui/button';

export function SidebarHeader() {
  const { settings, storeOption } = useSettings();
  const collapsed = settings.layouts.demo1.sidebarCollapse;

  const handleToggleClick = () => {
    storeOption('layouts.demo1.sidebarCollapse', !collapsed);
  };

  return (
    <div className="sidebar-header relative hidden shrink-0 items-center justify-between px-3 lg:flex lg:px-6">
      <Link to="/" className="flex items-center">
        {/* Wordmark when open, the mark alone once the sidebar collapses.
            The wordmark is a ~2.3:1 three-line lockup, so 150px wide is about
            all the 70px header can take. */}
        <img
          src={toAbsoluteUrl('/awsb-wordmark.svg')}
          className="default-logo h-auto w-[150px] max-w-none dark:invert"
          alt="AWSB"
        />
        <img
          src={toAbsoluteUrl('/awsb-mark.svg')}
          className="small-logo h-[26px] max-w-none dark:invert"
          alt="AWSB"
        />
      </Link>
      <Button
        onClick={handleToggleClick}
        size="sm"
        mode="icon"
        variant="outline"
        className={cn(
          'absolute start-full top-2/4 size-7 -translate-x-2/4 -translate-y-2/4 rtl:translate-x-2/4',
          collapsed ? 'ltr:rotate-180' : 'rtl:rotate-180',
        )}
      >
        <ChevronFirst className="size-4!" />
      </Button>
    </div>
  );
}
