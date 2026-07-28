import {
  Boxes,
  Building2,
  LayoutGrid,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { type MenuConfig } from './types';

export const MENU_SIDEBAR: MenuConfig = [
  {
    title: 'Overview',
    icon: LayoutGrid,
    path: '/',
  },
  {
    title: 'Asset Inventory',
    icon: Boxes,
    path: '/assets',
  },
  {
    title: 'Settings',
    icon: Settings,
    children: [
      { title: 'Unit / Branch', icon: Building2, path: '/settings/branches' },
      {
        title: 'Asset Category & Specs',
        icon: Boxes,
        path: '/settings/asset-categories',
      },
      { title: 'Departments', icon: Users, path: '/settings/departments' },
      {
        title: 'Users & Role Access',
        icon: ShieldCheck,
        path: '/settings/users',
      },
    ],
  },
];
