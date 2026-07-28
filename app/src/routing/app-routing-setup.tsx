import { AuthRouting } from '@/auth/auth-routing';
import { RequireAuth } from '@/auth/require-auth';
import { ErrorRouting } from '@/errors/error-routing';
import { Demo1Layout } from '@/layouts/demo1/layout';
import { AssetsPage } from '@/pages/assets/page';
import { OverviewPage } from '@/pages/overview/page';
import { AssetScanPage } from '@/pages/public/asset-scan-page';
import { AssetCategoriesPage } from '@/pages/settings/asset-categories/page';
import { BranchesPage } from '@/pages/settings/branches/page';
import { DepartmentsPage } from '@/pages/settings/departments/page';
import { UsersPage } from '@/pages/settings/users/page';
import { Navigate, Route, Routes } from 'react-router-dom';

export function AppRoutingSetup() {
  return (
    <Routes>
      {/* Scanning an asset QR label works without signing in. */}
      <Route path="/a/:token" element={<AssetScanPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<Demo1Layout />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/settings/branches" element={<BranchesPage />} />
          <Route
            path="/settings/asset-categories"
            element={<AssetCategoriesPage />}
          />
          <Route path="/settings/departments" element={<DepartmentsPage />} />
          <Route path="/settings/users" element={<UsersPage />} />
        </Route>
      </Route>

      <Route path="error/*" element={<ErrorRouting />} />
      <Route path="auth/*" element={<AuthRouting />} />
      <Route path="*" element={<Navigate to="/error/404" />} />
    </Routes>
  );
}
