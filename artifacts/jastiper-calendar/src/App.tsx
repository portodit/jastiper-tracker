import { Switch, Route, Redirect, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout";
import Dashboard from "@/pages/dashboard";
import BatchDetail from "@/pages/batch-detail";
import JastipersList from "@/pages/jastipers-list";
import JastiperDetail from "@/pages/jastiper-detail";
import RekapPage from "@/pages/rekap";
import PenjualanPage from "@/pages/penjualan";
import PenjualanCreatePage from "@/pages/penjualan-create";
import Login from "@/pages/login";
import SalesActivityPage from "@/pages/sales-activity";
import PenggunaPage from "@/pages/pengguna";
import DailyTaskPage from "@/pages/daily-task";
import DailyTaskFlowPage from "@/pages/daily-task-flow";
import DailyTaskStagePage from "@/pages/daily-task-stage";
import { useAuth } from "@/hooks/use-auth";
import { useLiveDataSync } from "@/hooks/use-live-sync";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      staleTime: 1000 * 60 * 5,
      retry: (failureCount, error: unknown) => {
        if ((error as { status?: number })?.status === 401) return false;
        return failureCount < 2;
      },
    },
  },
});

/** Komponen tanpa tampilan: menjaga data di layar tetap sinkron dengan server. */
function LiveDataSync() {
  useLiveDataSync();
  return null;
}

/**
 * Halaman yang boleh dibuka role officer: daftar jastiper (pendataan unit),
 * detail batch, dan penjualan. Halaman lain dialihkan ke daftar jastiper.
 */
function OfficerHome() {
  return <Redirect to="/jastipers" />;
}

function Router({ onLogout, user }: { onLogout: () => void; user?: { id: number; email: string; role: string } }) {
  const isOfficer = user?.role === "officer";

  return (
    <Layout onLogout={onLogout} user={user}>
      <LiveDataSync />
      {isOfficer ? (
        <Switch>
          <Route path="/jastipers" component={JastipersList} />
          <Route path="/batch/:id" component={BatchDetail} />
          <Route path="/penjualan" component={PenjualanPage} />
          <Route path="/penjualan/create" component={PenjualanCreatePage} />
          <Route component={OfficerHome} />
        </Switch>
      ) : (
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/batch/:id" component={BatchDetail} />
          <Route path="/jastipers" component={JastipersList} />
          <Route path="/jastiper/:id" component={JastiperDetail} />
          <Route path="/rekap" component={RekapPage} />
          <Route path="/penjualan" component={PenjualanPage} />
          <Route path="/penjualan/create" component={PenjualanCreatePage} />
          <Route path="/sales-activity" component={SalesActivityPage} />
          <Route path="/pengguna" component={PenggunaPage} />
          <Route path="/daily-task" component={DailyTaskPage} />
          <Route path="/daily-task/:date/stage/:stage" component={DailyTaskStagePage} />
          <Route path="/daily-task/:date" component={DailyTaskFlowPage} />
          <Route component={NotFound} />
        </Switch>
      )}
    </Layout>
  );
}

function AppInner() {
  const { isAuthenticated, login, logout, user } = useAuth();

  if (!isAuthenticated) {
    return <Login onLogin={login} />;
  }

  return <Router onLogout={logout} user={user ?? undefined} />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AppInner />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
