import type { RouteObject } from 'react-router'
import { RequireAuth } from '@/auth/RequireAuth'
import { ANALYST_ROLES, DEVELOPER_ROLES, MERCHANT_ROLES } from '@/auth/roles'
import { SiteLayout } from '@/layout/SiteLayout'
import { AuthCallbackPage } from '@/pages/auth/AuthCallbackPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { SettingsPage } from '@/pages/auth/SettingsPage'
import { HomePage } from '@/pages/home/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AssessmentDetailPage } from '@/pages/product/assessment-detail/AssessmentDetailPage'
import { AssessmentsPage } from '@/pages/product/assessments/AssessmentsPage'
import { BlocklistPage } from '@/pages/product/blocklist/BlocklistPage'
import { LazyCheckoutPage } from '@/pages/product/checkout/LazyCheckoutPage'
import { ProductPage } from '@/pages/product/home/ProductPage'
import { PaymentDetailPage } from '@/pages/product/payments/PaymentDetailPage'
import { PaymentsPage } from '@/pages/product/payments/PaymentsPage'
import { ReviewQueuePage } from '@/pages/product/review/ReviewQueuePage'
import { LazySimulatorPage } from '@/pages/product/simulate/LazySimulatorPage'
import { DashboardRoute } from '@/pages/dashboard/DashboardRoute'
import { InvocationDetailPage } from '@/pages/internal/llm/InvocationDetailPage'
import { LlmConsolePage } from '@/pages/internal/llm/LlmConsolePage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { RouteErrorPage } from '@/pages/RouteErrorPage'

// Routes follow DESIGN.md §8.8.2. Placeholders are replaced by their own tickets.
export const routes: RouteObject[] = [
  {
    element: <SiteLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'sample', element: <PlaceholderPage title="Interactive sample" ticket="RISK-122" /> },
      { path: 'about', element: <PlaceholderPage title="About us" ticket="RISK-123" /> },
      { path: 'pricing', element: <PlaceholderPage title="Pricing" ticket="RISK-123" /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'signup', element: <LoginPage intent="signup" /> },
      { path: 'auth/callback', element: <AuthCallbackPage /> },
      {
        // Any signed-in user (root CLAUDE.md §5.2).
        element: <RequireAuth />,
        children: [
          { path: 'product', element: <ProductPage /> },
          { path: 'dashboard', element: <DashboardRoute /> },
          { path: 'settings', element: <SettingsPage /> },
        ],
      },
      {
        element: <RequireAuth roles={ANALYST_ROLES} />,
        children: [
          { path: 'product/assessments', element: <AssessmentsPage /> },
          { path: 'product/assessments/:assessmentId', element: <AssessmentDetailPage /> },
          { path: 'product/review', element: <ReviewQueuePage /> },
          { path: 'product/simulate', element: <LazySimulatorPage /> },
          { path: 'product/blocklist', element: <BlocklistPage /> },
          { path: 'product/payments', element: <PaymentsPage /> },
          { path: 'product/payments/:paymentId', element: <PaymentDetailPage /> },
        ],
      },
      {
        element: <RequireAuth roles={MERCHANT_ROLES} />,
        children: [{ path: 'product/checkout', element: <LazyCheckoutPage /> }],
      },
      {
        // Never in the public navigation.
        element: <RequireAuth roles={DEVELOPER_ROLES} />,
        children: [
          { path: 'internal/llm', element: <LlmConsolePage /> },
          { path: 'internal/llm/invocations/:invocationId', element: <InvocationDetailPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
