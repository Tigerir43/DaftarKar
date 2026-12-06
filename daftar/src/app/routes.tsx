import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';

const Dashboard = lazy(() => import('@/pages/Dashboard'));
const FinanceLayout = lazy(() => import('@/pages/finance/FinanceLayout'));
const FinanceOverview = lazy(() => import('@/pages/finance/FinanceOverview'));
const Transactions = lazy(() => import('@/pages/finance/Transactions'));
const Accounts = lazy(() => import('@/pages/finance/Accounts'));
const Obligations = lazy(() => import('@/pages/finance/Obligations'));
const Installments = lazy(() => import('@/pages/finance/Installments'));
const Customers = lazy(() => import('@/pages/crm/Customers'));
const CustomerDetail = lazy(() => import('@/pages/crm/CustomerDetail'));
const Leads = lazy(() => import('@/pages/crm/Leads'));
const LeadDetail = lazy(() => import('@/pages/crm/LeadDetail'));
const FollowUps = lazy(() => import('@/pages/crm/FollowUps'));
const Projects = lazy(() => import('@/pages/projects/Projects'));
const ProjectDetail = lazy(() => import('@/pages/projects/ProjectDetail'));
const Tasks = lazy(() => import('@/pages/Tasks'));
const Calendar = lazy(() => import('@/pages/Calendar'));
const Reminders = lazy(() => import('@/pages/Reminders'));
const GrowthLayout = lazy(() => import('@/pages/growth/GrowthLayout'));
const GrowthDashboard = lazy(() => import('@/pages/growth/GrowthDashboard'));
const GrowthActivities = lazy(() => import('@/pages/growth/GrowthActivities'));
const GrowthHistory = lazy(() => import('@/pages/growth/GrowthHistory'));
const AdLayout = lazy(() => import('@/pages/advertising/AdLayout'));
const AdOverview = lazy(() => import('@/pages/advertising/AdOverview'));
const Campaigns = lazy(() => import('@/pages/advertising/Campaigns'));
const CampaignDetail = lazy(() => import('@/pages/advertising/CampaignDetail'));
const Channels = lazy(() => import('@/pages/advertising/Channels'));
const Ideas = lazy(() => import('@/pages/Ideas'));
const AiTools = lazy(() => import('@/pages/AiTools'));
const Notes = lazy(() => import('@/pages/Notes'));
const ReportsLayout = lazy(() => import('@/pages/reports/ReportsLayout'));
const ReportsOverview = lazy(() => import('@/pages/reports/ReportsOverview'));
const FinancialReport = lazy(() => import('@/pages/reports/FinancialReport'));
const CustomersReport = lazy(() => import('@/pages/reports/CustomersReport'));
const ProjectsReport = lazy(() => import('@/pages/reports/ProjectsReport'));
const MarketingReport = lazy(() => import('@/pages/reports/MarketingReport'));
const GrowthReport = lazy(() => import('@/pages/reports/GrowthReport'));
const Settings = lazy(() => import('@/pages/settings/Settings'));
const About = lazy(() => import('@/pages/about/About'));
const Privacy = lazy(() => import('@/pages/about/Privacy'));
const NotFound = lazy(() => import('@/pages/NotFound'));

export const routes = [
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: 'dashboard', element: <Dashboard /> },
      {
        path: 'finance',
        element: <FinanceLayout />,
        children: [
          { index: true, element: <FinanceOverview /> },
          // distinct keys: the same page component must not carry filters between these routes
          { path: 'transactions', element: <Transactions key="all" /> },
          { path: 'accounts', element: <Accounts /> },
          { path: 'income', element: <Transactions key="income" fixedType="income" /> },
          { path: 'expenses', element: <Transactions key="expense" fixedType="expense" /> },
          { path: 'receivables', element: <Obligations key="receivable" direction="receivable" /> },
          { path: 'payables', element: <Obligations key="payable" direction="payable" /> },
          { path: 'installments', element: <Installments /> },
        ],
      },
      { path: 'customers', element: <Customers /> },
      { path: 'customers/:id', element: <CustomerDetail /> },
      { path: 'leads', element: <Leads /> },
      { path: 'leads/:id', element: <LeadDetail /> },
      { path: 'follow-ups', element: <FollowUps /> },
      { path: 'projects', element: <Projects key="all" /> },
      { path: 'projects/active', element: <Projects key="active" activeOnly /> },
      { path: 'projects/:id', element: <ProjectDetail /> },
      { path: 'tasks', element: <Tasks /> },
      { path: 'calendar', element: <Calendar /> },
      { path: 'reminders', element: <Reminders /> },
      {
        path: 'growth',
        element: <GrowthLayout />,
        children: [
          { index: true, element: <GrowthDashboard /> },
          { path: 'activities', element: <GrowthActivities /> },
          { path: 'history', element: <GrowthHistory /> },
        ],
      },
      {
        path: 'advertising',
        element: <AdLayout />,
        children: [
          { index: true, element: <AdOverview /> },
          { path: 'campaigns', element: <Campaigns /> },
          { path: 'campaigns/:id', element: <CampaignDetail /> },
          { path: 'channels', element: <Channels /> },
        ],
      },
      { path: 'ideas', element: <Ideas /> },
      { path: 'ai-tools', element: <AiTools /> },
      { path: 'notes', element: <Notes /> },
      {
        path: 'reports',
        element: <ReportsLayout />,
        children: [
          { index: true, element: <ReportsOverview /> },
          { path: 'financial', element: <FinancialReport /> },
          { path: 'customers', element: <CustomersReport /> },
          { path: 'projects', element: <ProjectsReport /> },
          { path: 'marketing', element: <MarketingReport /> },
          { path: 'growth', element: <GrowthReport /> },
        ],
      },
      { path: 'settings', element: <Settings /> },
      { path: 'about', element: <About /> },
      { path: 'privacy', element: <Privacy /> },
      { path: '*', element: <NotFound /> },
    ],
  },
];

export const createRouter = () => createBrowserRouter(routes);
