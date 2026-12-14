import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ROLES } from '@erve/types';
import { DashboardPage } from '../pages/DashboardPage.js';
import { AuthenticatedShell } from '../shell/AuthenticatedShell.js';
import { RoleRoute } from './RoleRoute.js';
import { LoginRoute } from './LoginRoute.js';
import { FactoryTaskListPage } from '../pages/job-orders/FactoryTaskListPage.js';
import { FactoryTaskDetailPage } from '../pages/job-orders/FactoryTaskDetailPage.js';
import { FactoryReworkPage } from '../pages/qa/FactoryReworkPage.js';
import { QaInspectionPage } from '../pages/qa/QaInspectionPage.js';
import { QaQueuePage } from '../pages/qa/QaQueuePage.js';
import { useAuth } from '../auth/AuthContext.js';
import { OperationalJobOrderListPage } from '../pages/job-orders/OperationalJobOrderListPage.js';
import { canSubmitRetailStoreFifoAction, QA_EXECUTION_VIEW_ROLES, QA_OPERATION_ROLES } from '@erve/shared';
import { MobileContractRoute } from '../components/mobile/MobileContractRoute.js';
import { QualityActivityPage } from '../pages/qa/QualityActivityPage.js';
import { QualityExecutionPage } from '../pages/qa/QualityExecutionPage.js';
import { StoreInventory } from '../pages/distributor/inventory.js';
import { TransactionDetail, TransactionHistory } from '../pages/distributor/history.js';

const QA_ROUTE_ROLES = [...QA_OPERATION_ROLES, 'MERCHANDISER'] as const;

function DistributorRoute({ page }: { page: 'inventory' | 'sales' | 'returns' | 'history' | 'detail' }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!user) return null;
  const key = user.id + ':' + pathname;
  const canEnter = canSubmitRetailStoreFifoAction(user);
  return <RoleRoute allowed={['DISTRIBUTOR']}>
    {!canEnter ? <Navigate to="/dashboard" replace /> :
      page === 'history' ? <TransactionHistory key={key} account={user.id} /> :
      page === 'detail' ? <TransactionDetail key={key} account={user.id} /> :
      <StoreInventory key={key} account={user.id} canEnter={canEnter} action={page === 'sales' ? 'SALE' : page === 'returns' ? 'RETURN' : undefined} />}
  </RoleRoute>;
}

function QualityQueueRoute() {
  const { user } = useAuth();
  return (
    <MobileContractRoute contract="qualityWork">
      <QaQueuePage readOnly={!user?.roles.some((role) => role === 'ADMIN' || role === 'QA_USER')} />
    </MobileContractRoute>
  );
}

function DashboardRoute({ workspace = false }: { workspace?: boolean }) {
  const { user } = useAuth();
  return user ? <DashboardPage user={user} workspace={workspace} /> : null;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route
        element={
          <RoleRoute allowed={ROLES}>
            <AuthenticatedShell />
          </RoleRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardRoute />} />
        <Route path="/work" element={<DashboardRoute workspace />} />
        <Route path="/distributor/inventory" element={<DistributorRoute page="inventory" />} />
        <Route path="/distributor/sales" element={<DistributorRoute page="sales" />} />
        <Route path="/distributor/returns" element={<DistributorRoute page="returns" />} />
        <Route path="/distributor/history" element={<DistributorRoute page="history" />} />
        <Route path="/distributor/history/:kind/:id" element={<DistributorRoute page="detail" />} />
        <Route
          path="/factory-tasks"
          element={
            <RoleRoute allowed={['FACTORY_USER']}>
              <MobileContractRoute contract="assignedTasks">
                <FactoryTaskListPage />
              </MobileContractRoute>
            </RoleRoute>
          }
        />
        <Route
          path="/job-orders"
          element={
            <RoleRoute allowed={['ADMIN', 'MERCHANDISER', 'QA_USER']}>
              <OperationalJobOrderListPage />
            </RoleRoute>
          }
        />
        <Route
          path="/job-orders/:id"
          element={
            <RoleRoute allowed={['ADMIN', 'MERCHANDISER', 'QA_USER']}>
              <FactoryTaskDetailPage />
            </RoleRoute>
          }
        />
        <Route
          path="/factory-tasks/:id"
          element={
            <RoleRoute allowed={['FACTORY_USER']}>
              <FactoryTaskDetailPage />
            </RoleRoute>
          }
        />
        <Route
          path="/factory-rework"
          element={
            <RoleRoute allowed={QA_ROUTE_ROLES}>
              <FactoryReworkPage />
            </RoleRoute>
          }
        />
        <Route
          path="/qa"
          element={
            <RoleRoute allowed={QA_ROUTE_ROLES}>
              <QualityQueueRoute />
            </RoleRoute>
          }
        />
        <Route
          path="/quality-work/:jobOrderId/:activityId"
          element={
            <RoleRoute allowed={QA_ROUTE_ROLES}>
              <MobileContractRoute contract="qualityWork">
                <QualityActivityPage />
              </MobileContractRoute>
            </RoleRoute>
          }
        />
        <Route
          path="/qa/:id"
          element={
            <RoleRoute allowed={QA_ROUTE_ROLES}>
              <QaInspectionPage />
            </RoleRoute>
          }
        />
        <Route
          path="/quality-executions/:executionId"
          element={
            <RoleRoute allowed={QA_EXECUTION_VIEW_ROLES}>
              <QualityExecutionPage />
            </RoleRoute>
          }
        />
      </Route>
      <Route path="/" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
