import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import Landing from '@/pages/landing';
import StaffLogin from '@/pages/staff/login';
import Dashboard from '@/pages/staff/dashboard';
import Orders from '@/pages/staff/orders';
import Rooms from '@/pages/staff/rooms';
import MenuAdmin from '@/pages/staff/menu';
import QrAdmin from '@/pages/staff/qr';
import Statistics from '@/pages/staff/statistics';
import SettingsAdmin from '@/pages/staff/settings';
import UsersAdmin from '@/pages/staff/users';
import AuditAdmin from '@/pages/staff/audit';
import GuestEntry from '@/pages/guest/entry';
import GuestHome from '@/pages/guest/home';
import GuestServices from '@/pages/guest/services';
import GuestCart from '@/pages/guest/cart';
import GuestOrders from '@/pages/guest/orders';
import GuestPayment from '@/pages/guest/payment';
import GuestPaymentResult from '@/pages/guest/result';
import GuestGuide from '@/pages/guest/guide';
import { BrandTheme } from '@/components/brand-theme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
});

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Landing} />
        <Route path="/front/login" component={StaffLogin} />
        <Route path="/front/dashboard" component={Dashboard} />
        <Route path="/front/orders" component={Orders} />
        <Route path="/front/rooms" component={Rooms} />
        <Route path="/admin/menu" component={MenuAdmin} />
        <Route path="/admin/qr" component={QrAdmin} />
        <Route path="/admin/statistics" component={Statistics} />
        <Route path="/admin/settings" component={SettingsAdmin} />
        <Route path="/admin/users" component={UsersAdmin} />
        <Route path="/admin/audit" component={AuditAdmin} />
        <Route path="/guest/room/:roomToken" component={GuestEntry} />
        <Route path="/guest" component={GuestHome} />
        <Route path="/guest/services" component={GuestServices} />
        <Route path="/guest/cart" component={GuestCart} />
        <Route path="/guest/orders" component={GuestOrders} />
        <Route path="/guest/payment/result" component={GuestPaymentResult} />
        <Route path="/guest/payment/:orderId" component={GuestPayment} />
        <Route path="/guest/guide" component={GuestGuide} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrandTheme />
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
