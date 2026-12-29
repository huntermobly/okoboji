import React, { Suspense, lazy, useEffect } from "react";
import { Route, Switch, useLocation } from "wouter";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { StoreProvider } from "./contexts/StoreContext";
import { StudioHeader } from "./components/StudioHeader";
import { StudioFooter } from "./components/StudioFooter";
import { CompareBar } from "./components/CompareBar";
import { PhotoSearchModal } from "./components/PhotoSearchModal";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import { trackAiReferrerOnce } from "./lib/seoHead";

const Catalog = lazy(() => import("./pages/Catalog"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Compare = lazy(() => import("./pages/Compare"));
const Saved = lazy(() => import("./pages/Saved"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Quote = lazy(() => import("./pages/Quote"));
const Account = lazy(() => import("./pages/Account"));
const Support = lazy(() => import("./pages/Support"));
const DeploymentGuide = lazy(() => import("./pages/DeploymentGuide"));
const About = lazy(() => import("./pages/About"));
const Guides = lazy(() => import("./pages/Guides"));
const PolicyPage = lazy(() => import("./pages/PolicyPage"));
const SearchPage = lazy(() => import("./pages/Search"));
const SeoInsights = lazy(() => import("./pages/SeoInsights"));
const AdminConsole = lazy(() => import("./pages/admin/AdminConsole"));

function PageFallback() {
  return (
    <div className="studio-shell py-14" aria-live="polite">
      <div className="h-56 bg-[#FFFCF6] border border-[#D8CABB] animate-pulse" />
    </div>
  );
}

function ScrollManager() {
  const [location] = useLocation();
  useEffect(() => {
    trackAiReferrerOnce();
    // Catalog handles its own scroll restoration; scroll other pages to top on route change
    if (!location.startsWith("/catalog") && !location.startsWith("/category/")) {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [location]);
  return null;
}

function Router() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Switch>
        <Route path="/admin" component={AdminConsole} />
        <Route path="/admin/:section" component={AdminConsole} />
        <Route path="/" component={Home} />
        <Route path="/catalog" component={Catalog} />
        <Route path="/category/:slug" component={Catalog} />
        <Route path="/product/:slug" component={ProductDetail} />
        <Route path="/compare" component={Compare} />
        <Route path="/saved" component={Saved} />
        <Route path="/cart" component={Cart} />
        <Route path="/checkout" component={Checkout} />
        <Route path="/quote" component={Quote} />
        <Route path="/account" component={Account} />
        <Route path="/support" component={Support} />
        <Route path="/deployment" component={DeploymentGuide} />
        <Route path="/about" component={About} />
        <Route path="/guides" component={Guides} />
        <Route path="/guides/:slug" component={Guides} />
        <Route path="/policies/:slug" component={PolicyPage} />
        <Route path="/search" component={SearchPage} />
        <Route path="/seo-insights" component={SeoInsights} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  const [location] = useLocation();
  const isAdminRoute = location === "/admin" || location.startsWith("/admin/");

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <StoreProvider>
            <Toaster position="bottom-right" />
            <ScrollManager />
            {isAdminRoute ? (
              <Router />
            ) : (
              <div className="min-h-screen flex flex-col bg-[#F7F2E8] text-[#211E1B]">
                <StudioHeader />
                <main id="main-content" className="flex-1">
                  <Router />
                </main>
                <StudioFooter />
                <CompareBar />
                <PhotoSearchModal />
              </div>
            )}
          </StoreProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
