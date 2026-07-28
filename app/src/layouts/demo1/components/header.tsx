import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/context/auth-context';
import { Menu } from 'lucide-react';
import { useLocation } from 'react-router';
import { Link } from 'react-router-dom';
import { MENU_SIDEBAR } from '@/config/menu.config';
import { MenuItem } from '@/config/types';
import { toAbsoluteUrl } from '@/lib/helpers';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { useMenu } from '@/hooks/use-menu';
import { useScrollPosition } from '@/hooks/use-scroll-position';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Container } from '@/components/common/container';
import { SidebarMenu } from './sidebar-menu';
import { UserMenu } from './user-menu';

export function Header() {
  const [isSidebarSheetOpen, setIsSidebarSheetOpen] = useState(false);
  const { pathname } = useLocation();
  const mobileMode = useIsMobile();
  const { user } = useAuth();
  const { getBreadcrumb } = useMenu(pathname);
  const breadcrumb: MenuItem[] = getBreadcrumb(MENU_SIDEBAR);

  const scrollPosition = useScrollPosition();
  const headerSticky: boolean = scrollPosition > 0;

  useEffect(() => {
    setIsSidebarSheetOpen(false);
  }, [pathname]);

  const initials = (user?.name || 'IT')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <header
      className={cn(
        'header fixed start-0 end-0 top-0 z-10 flex shrink-0 items-stretch border-b border-transparent bg-background pe-[var(--removed-body-scroll-bar-size,0px)]',
        headerSticky && 'border-b border-border',
      )}
    >
      <Container className="flex items-stretch justify-between lg:gap-4">
        <div className="flex items-center gap-2.5 lg:hidden">
          <Link to="/" className="flex shrink-0 items-center">
            <img
              src={toAbsoluteUrl('/awsb-wordmark.svg')}
              className="h-[22px] max-w-none dark:invert"
              alt="AWSB"
            />
          </Link>
          {mobileMode && (
            <Sheet
              open={isSidebarSheetOpen}
              onOpenChange={setIsSidebarSheetOpen}
            >
              <SheetTrigger asChild>
                <Button variant="ghost" mode="icon">
                  <Menu className="text-muted-foreground/70" />
                </Button>
              </SheetTrigger>
              <SheetContent
                className="w-[275px] gap-0 p-0"
                side="left"
                close={false}
              >
                <SheetHeader className="space-y-0 p-0" />
                <SheetBody className="overflow-y-auto p-0">
                  <SidebarMenu />
                </SheetBody>
              </SheetContent>
            </Sheet>
          )}
        </div>

        {/* Breadcrumb trail for the current page */}
        <div className="hidden items-center gap-1.5 text-sm font-medium lg:flex">
          {breadcrumb.map((item, index) => (
            <span key={index} className="flex items-center gap-1.5">
              {index > 0 && <span className="text-muted-foreground">/</span>}
              <span
                className={cn(
                  index === breadcrumb.length - 1
                    ? 'text-mono'
                    : 'text-muted-foreground',
                )}
              >
                {item.title}
              </span>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden text-end lg:block">
            <div className="text-sm font-medium text-mono">{user?.name}</div>
            <div className="text-xs text-muted-foreground">
              {user?.role_name}
            </div>
          </div>
          <UserMenu
            trigger={
              <button
                type="button"
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
              >
                {initials}
              </button>
            }
          />
        </div>
      </Container>
    </header>
  );
}
