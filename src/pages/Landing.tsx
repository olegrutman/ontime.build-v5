import {
  LandingHeader,
  Footer,
  StickyMobileCTA,
  ConnectedJobsiteStory,
  PricingSection,
  FAQSection,
  CTASection,
} from '@/components/landing';

import { Navigate, useSearchParams } from '@/lib/router-compat';
import { useAuth } from '@/hooks/useAuth';

export default function Landing() {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  // Returning signed-in users go straight to their dashboard; ?site=1 still shows the public page.
  if (!loading && user && params.get('site') !== '1') return <Navigate to="/dashboard" replace />;
  return (
    <div className="landing-root min-h-screen bg-background">
      <LandingHeader />
      <main>
        <ConnectedJobsiteStory />
        <PricingSection />
        <FAQSection />
        <CTASection />
      </main>
      <Footer />
      <StickyMobileCTA />
    </div>
  );
}
