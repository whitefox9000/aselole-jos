import { ReactNode } from 'react';
import { useAuth } from '@/auth/context/auth-context';
import { LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';

export function UserMenu({ trigger }: { trigger: ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/auth/signin', { replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent className="w-64" align="end" sideOffset={10}>
        <DropdownMenuLabel className="flex flex-col gap-1 p-3">
          <span className="text-sm font-semibold text-mono">
            {user?.name || 'Signed in'}
          </span>
          <span className="text-xs font-normal text-muted-foreground">
            {user?.email}
          </span>
          {user?.role_name && (
            <Badge
              variant="primary"
              appearance="light"
              size="sm"
              className="mt-1 w-fit"
            >
              <ShieldCheck className="size-3" />
              {user.role_name}
            </Badge>
          )}
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
          <span className="flex items-center gap-2 text-accent-foreground">
            {theme === 'dark' ? (
              <Moon className="size-4 text-muted-foreground" />
            ) : (
              <Sun className="size-4 text-muted-foreground" />
            )}
            Dark mode
          </span>
          <Switch
            size="sm"
            checked={theme === 'dark'}
            onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
          />
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={handleLogout} className="text-destructive">
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
