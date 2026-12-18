import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import Privacy from "@/pages/Privacy";
import Terms from "@/pages/Terms";
import { lazy, Suspense } from "react";
import { Redirect, Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import SeoHead from "./components/SeoHead";
import { ThemeProvider } from "./contexts/ThemeContext";
import { AuthProvider, RequireAuth } from "./contexts/AuthContext";
import Home from "./pages/Home";
import Pricing from "./pages/Pricing";
import About from "./pages/About";
import Contact from "./pages/Contact";
import FeaturePage from "./pages/FeaturePage";
import { FEATURE_PAGES } from "./content/marketing";

// Marketing pages above are bundled eagerly: they are prerendered at build
// time and hydrated. App screens below load on demand, so a visitor to the
// marketing pages does not download the whole dispatch centre.
const Login = lazy(() => import("./pages/Login"));
const Tracking = lazy(() => import("./pages/Tracking"));
const DriverWorkspace = lazy(() => import("./pages/DriverWorkspace"));
const Team = lazy(() => import("./pages/Team"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Settings = lazy(() => import("./pages/Settings"));
const Jobs = lazy(() => import("./pages/Jobs"));
const Fleet = lazy(() => import("./pages/Fleet"));
const Drivers = lazy(() => import("./pages/Drivers"));
const Messenger = lazy(() => import("./pages/Messenger"));
const Maintenance = lazy(() => import("./pages/Maintenance"));
const VehicleChecks = lazy(() => import("./pages/VehicleChecks"));
const POD = lazy(() => import("./pages/POD"));
const Reports = lazy(() => import("./pages/Reports"));
const Incidents = lazy(() => import("./pages/Incidents"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const AcceptInvitation = lazy(() => import("./pages/AcceptInvitation"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));

function ScreenLoading() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" role="status" aria-label="Loading" />
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<ScreenLoading />}>
    <Switch>
      {/* Public marketing pages (prerendered, see scripts/prerender.mjs) */}
      <Route path="/" component={Home} />
      <Route path="/pricing" component={Pricing} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      <Route path="/about" component={About} />
      <Route path="/contact" component={Contact} />
      {FEATURE_PAGES.map((f) => (
        <Route key={f.path} path={f.path}>
          <FeaturePage page={f} />
        </Route>
      ))}

      {/* Public app screens */}
      <Route path="/login" component={Login} />
      <Route path="/auth/callback" component={AuthCallback} />
      {/* Public on purpose: an invited driver arrives here before a session
          exists, so RequireAuth would lock them out of their own activation. */}
      <Route path="/accept-invitation" component={AcceptInvitation} />
      {/* Public on purpose: somebody following a recovery link has no role yet,
          so RequireAuth would lock them out of setting a new password. */}
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/track/:token" component={Tracking} />

      {/* Protected routes */}
      <Route path="/dashboard">
        <RequireAuth fallback={<Login />}><Dashboard /></RequireAuth>
      </Route>
      <Route path="/jobs">
        <RequireAuth fallback={<Login />}><Jobs /></RequireAuth>
      </Route>
      <Route path="/fleet">
        <RequireAuth fallback={<Login />}><Fleet /></RequireAuth>
      </Route>
      <Route path="/drivers">
        <RequireAuth fallback={<Login />}><Drivers /></RequireAuth>
      </Route>
      <Route path="/routes"><Redirect to="/dashboard" /></Route>
      <Route path="/messenger">
        <RequireAuth fallback={<Login />}><Messenger /></RequireAuth>
      </Route>
      <Route path="/maintenance">
        <RequireAuth fallback={<Login />}><Maintenance /></RequireAuth>
      </Route>
      <Route path="/vehicle-checks">
        <RequireAuth fallback={<Login />}><VehicleChecks /></RequireAuth>
      </Route>
      <Route path="/pod">
        <RequireAuth fallback={<Login />}><POD /></RequireAuth>
      </Route>
      <Route path="/alerts"><Redirect to="/dashboard" /></Route>
      <Route path="/analytics"><Redirect to="/dashboard" /></Route>
      <Route path="/reports">
        <RequireAuth fallback={<Login />}><Reports /></RequireAuth>
      </Route>
      <Route path="/team">
        <RequireAuth fallback={<Login />}><Team /></RequireAuth>
      </Route>
      <Route path="/settings">
        <RequireAuth fallback={<Login />}><Settings /></RequireAuth>
      </Route>
      <Route path="/incidents">
        <RequireAuth fallback={<Login />}><Incidents /></RequireAuth>
      </Route>
      <Route path="/fuel-reports"><Redirect to="/dashboard" /></Route>
      <Route path="/document-scanner"><Redirect to="/dashboard" /></Route>
      <Route path="/wtd"><Redirect to="/dashboard" /></Route>

      {/* Driver workspace: only role=driver; data access is enforced by RLS. */}
      <Route path="/driver">
        <RequireAuth fallback={<Login />} allow={["driver"]}><DriverWorkspace /></RequireAuth>
      </Route>

      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <SeoHead />
            <Router />
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
