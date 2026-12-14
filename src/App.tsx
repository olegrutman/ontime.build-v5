import { lazy, Suspense, type ReactNode, Component, type ErrorInfo } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { DemoProvider } from "@/contexts/DemoContext";
import { Skeleton } from "@/components/ui/skeleton";
import { useDemo } from "@/contexts/DemoContext";
import { DemoBanner } from "@/components/demo";
import { SashaBubble } from "@/components/sasha";
import { SmsOptInPrompt } from "@/components/sms/SmsOptInPrompt";
import { SashaGuideProvider } from "@/hooks/useSashaGuide";
import { RequirePlatformRole } from "@/components/platform/RequirePlatformRole";
import { ImpersonationBanner } from "@/components/platform/ImpersonationBanner";
import { NativeDeepLinkHandler } from "@/components/auth/NativeDeepLinkHandler";
import { Button } from "@/components/ui/button";
import { RoleThemeBridge } from "@/contexts/RoleThemeContext";

// 1. QueryClient with sensible defaults
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

// 5. Lazy-loaded page components
const Landing = lazy(() => import("./pages/Landing"));
const RolePage = lazy(() => import("./pages/RolePage"));
const Dashboard = lazy(() => import("./pages/Dashboard"));

const AuthPage = lazy(() => import("./pages/AuthPage"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));

const CreateProjectNew = lazy(() => import("./pages/CreateProjectNew"));
const ProjectHome = lazy(() => import("./pages/ProjectHome"));
const EditProjectScope = lazy(() => import("./pages/EditProjectScope"));
const EditProject = lazy(() => import("./pages/EditProject"));
const PartnerDirectory = lazy(() => import("./pages/PartnerDirectory"));
const ProjectsArchive = lazy(() => import("./pages/ProjectsArchive"));
const OrgTeam = lazy(() => import("./pages/OrgTeam"));

const CatalogPage = lazy(() => import("./pages/CatalogPage"));
const SupplierEstimates = lazy(() => import("./pages/SupplierEstimates"));
// MaterialOrders removed — flow consolidated into PurchaseOrders; /orders now redirects.
const PurchaseOrders = lazy(() => import("./pages/PurchaseOrders"));
const Reminders = lazy(() => import("./pages/Reminders"));
const FieldReportRequests = lazy(() => import("./pages/FieldReportRequests"));
const SupplierInventory = lazy(() => import("./pages/SupplierInventory"));
const SupplierProjectEstimates = lazy(() => import("./pages/SupplierProjectEstimates"));
const RFIs = lazy(() => import("./pages/RFIs"));
const RFIListPage = lazy(() => import("./pages/RFIListPage"));
const RFIDetailPage = lazy(() => import("./pages/RFIDetailPage"));
const CreateRFIPage = lazy(() => import("./pages/CreateRFIPage"));
const COApprovalPage = lazy(() => import("./pages/external/COApprovalPage"));
const COExternalView = lazy(() => import("./pages/external/COExternalView"));
const InvoiceApprovalPage = lazy(() => import("./pages/external/InvoiceApprovalPage"));
const POSupplierPricingPage = lazy(() => import("./pages/external/POSupplierPricingPage"));
const Profile = lazy(() => import("./pages/Profile"));
const Settings = lazy(() => import("./pages/Settings"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Install = lazy(() => import("./pages/Install"));
const PrivacyPolicy = lazy(() => import("./pages/legal/PrivacyPolicy"));
const SmsConsent = lazy(() => import("./pages/legal/SmsConsent"));
const AccountDeleted = lazy(() => import("./pages/AccountDeleted"));
const TermsOfService = lazy(() => import("./pages/legal/TermsOfService"));
const SecurityPage = lazy(() => import("./pages/legal/SecurityPage"));
const CODetailPage = lazy(() => import("./pages/CODetail"));
const COPickerV3Page = lazy(() => import("./pages/COPickerV3"));
const CONewIntakePage = lazy(() => import("./pages/CONewIntake"));
const CONewStartPage = lazy(() => import("./pages/CONewStart"));
const ProposalBuilderPage = lazy(() => import("./pages/ProposalBuilder"));

const SashaChangeOrderDemoPage = lazy(() => import("./pages/SashaChangeOrderDemo"));
const SashaInvoiceDemoPage = lazy(() => import("./pages/SashaInvoiceDemo"));
const SashaContractInvoiceDemoPage = lazy(() => import("./pages/SashaContractInvoiceDemo"));
const COActionsDesign2Preview = lazy(() => import("./pages/COActionsDesign2Preview"));
const SashaPopupDesignsPreview = lazy(() => import("./pages/SashaPopupDesignsPreview"));
const FinishProjectSetup = lazy(() => import("./pages/FinishProjectSetup"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));

// Legacy wizards — routes redirect to setup flow, lazy imports removed
const ProjectSOVPage = lazy(() => import("./pages/ProjectSOVPage"));
const QuickCapture = lazy(() => import("./pages/QuickCapture"));
// GCProjectOverview removed — legacy static mockup; route now redirects to ProjectHome.
const ProjectSettings = lazy(() => import("./pages/ProjectSettings"));
const ContractScopeWizard = lazy(() => import("./pages/ContractScopeWizard"));
const PaymentApplicationsPage = lazy(() => import("./pages/PaymentApplicationsPage"));

// Platform Admin pages
const PlatformDashboard = lazy(() => import("./pages/platform/PlatformDashboard"));
const PlatformOrgs = lazy(() => import("./pages/platform/PlatformOrgs"));
const PlatformOrgDetail = lazy(() => import("./pages/platform/PlatformOrgDetail"));
const PlatformUsers = lazy(() => import("./pages/platform/PlatformUsers"));
const PlatformUserDetail = lazy(() => import("./pages/platform/PlatformUserDetail"));
const PlatformProjects = lazy(() => import("./pages/platform/PlatformProjects"));
const PlatformProjectDetail = lazy(() => import("./pages/platform/PlatformProjectDetail"));
const PlatformLogs = lazy(() => import("./pages/platform/PlatformLogs"));
const PlatformPlans = lazy(() => import("./pages/platform/PlatformPlans"));
const PlatformSetup = lazy(() => import("./pages/platform/PlatformSetup"));
const PlatformRoles = lazy(() => import("./pages/platform/PlatformRoles"));
const PlatformKPIs = lazy(() => import("./pages/platform/PlatformKPIs"));
const PlatformQA = lazy(() => import("./pages/platform/PlatformQA"));
const PlatformCOScenarios = lazy(() => import("./pages/platform/PlatformCOScenarios"));



// 4. Route protection wrapper
function ConnectionErrorScreen() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">Unable to connect to Ontime.Build</h1>
      <p className="text-muted-foreground max-w-md text-sm">
        We couldn't reach the Ontime.Build service. This is usually a network or
        firewall restriction. Check your connection, or ask your network
        administrator to allow access to Ontime.Build and its backend service.
      </p>
      <Button onClick={() => window.location.reload()}>Try again</Button>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, connectionError } = useAuth();
  const { isDemoMode } = useDemo();
  if (isDemoMode) return <>{children}</>;
  if (connectionError && !user) return <ConnectionErrorScreen />;
  if (loading)
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Skeleton className="h-8 w-32" />
      </div>
    );
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

// 6. Error Boundary
interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Application error:", error, errorInfo);
    const w = window as unknown as { __ontimeErrors?: unknown[] };
    if (Array.isArray(w.__ontimeErrors)) {
      w.__ontimeErrors.push({ message: error.message, stack: error.stack, info: errorInfo.componentStack });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen gap-4 p-6 text-center">
          <h1 className="text-2xl font-bold">Something went wrong</h1>
          <p className="text-muted-foreground max-w-md">
            An unexpected error occurred. Please try refreshing the page.
          </p>
          <Button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
          >
            Refresh Page
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Suspense fallback
function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <Skeleton className="h-8 w-32" />
    </div>
  );
}

function AuthenticatedSashaBubble() {
  const { user } = useAuth();
  const { isDemoMode } = useDemo();
  if (!user && !isDemoMode) return null;
  return <SashaBubble />;
}

function AppRoutes() {
  return (
    <div className="flex flex-col min-h-screen">
      <ImpersonationBanner />
      <DemoBanner />
      <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/for/:slug" element={<RolePage />} />
            
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/verify-email" element={<AuthPage />} />
            <Route path="/signup" element={<AuthPage />} />
            <Route path="/reset-password" element={<AuthPage />} />
            <Route path="/install" element={<Install />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/sms-consent" element={<SmsConsent />} />
            <Route path="/account-deleted" element={<AccountDeleted />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/security" element={<SecurityPage />} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />
            <Route path="/external/co-approve/:token" element={<COApprovalPage />} />
            <Route path="/external/co/:token" element={<COExternalView />} />
            <Route path="/external/invoice/:token" element={<InvoiceApprovalPage />} />
            <Route path="/external/po/:token" element={<POSupplierPricingPage />} />
            <Route path="/co-actions-design-2-preview" element={<COActionsDesign2Preview />} />
            <Route path="/sasha-popup-designs" element={<SashaPopupDesignsPreview />} />

            {/* Protected routes */}
            <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
            <Route path="/create-project" element={<RequireAuth><CreateProjectNew /></RequireAuth>} />
            <Route path="/project/:id/edit" element={<RequireAuth><EditProject /></RequireAuth>} />
            <Route path="/project/:id/setup" element={<RequireAuth><FinishProjectSetup /></RequireAuth>} />
            <Route path="/project/:id/contracts" element={<RequireAuth><Navigate to="../setup" replace /></RequireAuth>} />
            <Route path="/project/:id/change-orders/quick" element={<RequireAuth><QuickCapture /></RequireAuth>} />
            
            <Route path="/project/:id/change-orders/start" element={<RequireAuth><CONewStartPage /></RequireAuth>} />
            <Route path="/project/:id/proposals/new" element={<RequireAuth><ProposalBuilderPage /></RequireAuth>} />
            <Route path="/project/:id/proposals/:proposalId/edit" element={<RequireAuth><ProposalBuilderPage /></RequireAuth>} />

            <Route path="/project/:id/change-orders/new" element={<RequireAuth><CONewIntakePage /></RequireAuth>} />
            <Route path="/project/:id/change-orders/new/manual" element={<RequireAuth><COPickerV3Page /></RequireAuth>} />
            <Route path="/project/:id/change-orders/builder" element={<RequireAuth><COPickerV3Page /></RequireAuth>} />
            {/* Earlier Guided links open the combined builder. */}
            <Route path="/project/:id/change-orders/guided" element={<RequireAuth><COPickerV3Page /></RequireAuth>} />
            <Route path="/project/:id/change-orders/test-drive" element={<RequireAuth><SashaChangeOrderDemoPage /></RequireAuth>} />
            <Route path="/project/:id/invoices/test-drive" element={<RequireAuth><SashaInvoiceDemoPage /></RequireAuth>} />
            <Route path="/project/:id/contract-billing/test-drive" element={<RequireAuth><SashaContractInvoiceDemoPage /></RequireAuth>} />
            <Route path="/project/:id/change-orders/intake" element={<RequireAuth><CONewIntakePage /></RequireAuth>} />
            <Route path="/project/:id/change-orders/:coId/add-items" element={<RequireAuth><COPickerV3Page /></RequireAuth>} />
            <Route path="/project/:id/change-orders/:coId" element={<RequireAuth><CODetailPage /></RequireAuth>} />
            {/* Legacy wizard routes — redirect to unified setup flow */}
            <Route path="/project/:id/details-wizard" element={<RequireAuth><Navigate to="../setup" replace /></RequireAuth>} />
            <Route path="/project/:id/scope-wizard" element={<RequireAuth><Navigate to="../setup" replace /></RequireAuth>} />
            <Route path="/project/:id/contract/:contractId/scope" element={<RequireAuth><ContractScopeWizard /></RequireAuth>} />
            <Route path="/projects/:id/scope" element={<RequireAuth><EditProjectScope /></RequireAuth>} />
            {/* Legacy static-mockup route redirected to real ProjectHome (was leaking hardcoded demo data). */}
            <Route path="/project/:id/gc-overview" element={<RequireAuth><Navigate to=".." replace /></RequireAuth>} />
            <Route path="/project/:id/settings" element={<RequireAuth><ProjectSettings /></RequireAuth>} />
            <Route path="/project/:id/rfis/new" element={<RequireAuth><CreateRFIPage /></RequireAuth>} />
            <Route path="/project/:id/rfis/:rfiId" element={<RequireAuth><RFIDetailPage /></RequireAuth>} />
            <Route path="/project/:id" element={<RequireAuth><ProjectHome /></RequireAuth>} />
            <Route path="/project/:id/:section" element={<RequireAuth><ProjectHome /></RequireAuth>} />
            <Route path="/partners" element={<RequireAuth><PartnerDirectory /></RequireAuth>} />
            <Route path="/projects/archive" element={<RequireAuth><ProjectsArchive /></RequireAuth>} />
            
            <Route path="/org/team" element={<RequireAuth><OrgTeam /></RequireAuth>} />
            <Route path="/catalog" element={<RequireAuth><CatalogPage /></RequireAuth>} />
            <Route path="/estimates" element={<RequireAuth><SupplierEstimates /></RequireAuth>} />
            <Route path="/orders" element={<Navigate to="/purchase-orders" replace />} />
            <Route path="/purchase-orders" element={<RequireAuth><PurchaseOrders /></RequireAuth>} />
            <Route path="/reminders" element={<RequireAuth><Reminders /></RequireAuth>} />
            <Route path="/field-report-requests" element={<RequireAuth><FieldReportRequests /></RequireAuth>} />
            
            <Route path="/supplier/inventory" element={<RequireAuth><SupplierInventory /></RequireAuth>} />
            <Route path="/supplier/estimates" element={<RequireAuth><SupplierProjectEstimates /></RequireAuth>} />
            <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
            <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
            <Route path="/rfis" element={<RequireAuth><RFIs /></RequireAuth>} />

            {/* Platform Admin routes */}
            <Route path="/platform" element={<RequirePlatformRole><PlatformDashboard /></RequirePlatformRole>} />
            <Route path="/platform/orgs" element={<RequirePlatformRole><PlatformOrgs /></RequirePlatformRole>} />
            <Route path="/platform/orgs/:orgId" element={<RequirePlatformRole><PlatformOrgDetail /></RequirePlatformRole>} />
            <Route path="/platform/users" element={<RequirePlatformRole><PlatformUsers /></RequirePlatformRole>} />
            <Route path="/platform/users/:userId" element={<RequirePlatformRole><PlatformUserDetail /></RequirePlatformRole>} />
            <Route path="/platform/projects" element={<RequirePlatformRole><PlatformProjects /></RequirePlatformRole>} />
            <Route path="/platform/projects/:projectId" element={<RequirePlatformRole><PlatformProjectDetail /></RequirePlatformRole>} />
            <Route path="/platform/logs" element={<RequirePlatformRole><PlatformLogs /></RequirePlatformRole>} />
            <Route path="/platform/plans" element={<RequirePlatformRole><PlatformPlans /></RequirePlatformRole>} />
            <Route path="/platform/rules" element={<RequirePlatformRole><PlatformRoles /></RequirePlatformRole>} />
            <Route path="/platform/kpis" element={<RequirePlatformRole><PlatformKPIs /></RequirePlatformRole>} />
            <Route path="/platform/setup" element={<RequirePlatformRole><PlatformSetup /></RequirePlatformRole>} />
            <Route path="/platform/qa" element={<RequirePlatformRole><PlatformQA /></RequirePlatformRole>} />
            <Route path="/platform/co-scenarios" element={<RequirePlatformRole><PlatformCOScenarios /></RequirePlatformRole>} />
            


            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <AuthenticatedSashaBubble />
      <SmsOptInPrompt />
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <RoleThemeBridge />
      <DemoProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <NativeDeepLinkHandler />
            <SashaGuideProvider>
              <AppRoutes />
            </SashaGuideProvider>
          </BrowserRouter>
        </TooltipProvider>
      </DemoProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
