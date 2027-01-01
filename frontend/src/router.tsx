import type { RouteObject } from 'react-router'
import { SiteLayout } from '@/layout/SiteLayout'
import { HomePage } from '@/pages/home/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { AssessmentDetailPage } from '@/pages/product/assessment-detail/AssessmentDetailPage'
import { AssessmentsPage } from '@/pages/product/assessments/AssessmentsPage'
import { ReviewQueuePage } from '@/pages/product/review/ReviewQueuePage'
import { LazySimulatorPage } from '@/pages/product/simulate/LazySimulatorPage'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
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
      { path: 'product', element: <PlaceholderPage title="Product" ticket="RISK-125" /> },
      // Open with mock data until login (RISK-124) puts /product behind authentication.
      { path: 'product/assessments', element: <AssessmentsPage /> },
      { path: 'product/assessments/:assessmentId', element: <AssessmentDetailPage /> },
      { path: 'product/review', element: <ReviewQueuePage /> },
      { path: 'product/simulate', element: <LazySimulatorPage /> },
      { path: 'dashboard', element: <DashboardPage /> },
      // Developer / admin only once login exists (RISK-124); never in the public navigation.
      { path: 'internal/llm', element: <LlmConsolePage /> },
      { path: 'internal/llm/invocations/:invocationId', element: <InvocationDetailPage /> },
      { path: 'login', element: <PlaceholderPage title="Log in" ticket="RISK-124" /> },
      { path: 'signup', element: <PlaceholderPage title="Sign up" ticket="RISK-124" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
