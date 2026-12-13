import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, Check } from 'lucide-react';

const ConsentCheckpointModal = lazy(() => import('../components/ui/ConsentCheckpointModal'));
const WhyTrust = lazy(() => import('./TrustStripe'));
const HowItWorks = lazy(() => import('./HowitWorks'));
const FeatureSection = lazy(() => import('./FeatureSection'));
const TrustSafetySection = lazy(() => import('./TrustSafetySection'));
const Testimonials = lazy(() => import('./Testimonials'));
const FAQSection = lazy(() => import('./Faq'));
const ContactSection = lazy(() => import('./ContactSection'));


const trustItems = [
  'Verified Users',
  'Secure Conversations',
  'Transparent Negotiation',
  'Local Lending'
];

 

function TrustBadge({ label }) {
  return (
    <li className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs sm:text-sm font-semibold text-muted-foreground shadow-2xs transition-all hover:border-primary/50 hover:text-foreground">
      <Check className="h-4 w-4 text-primary shrink-0" />
      <span>{label}</span>
    </li>
  );
}

function DeferredSection({ id, minHeight = '280px', forceMount = false, children }) {
  const ref = useRef(null);
  const [shouldRender, setShouldRender] = useState(forceMount);

  useEffect(() => {
    if (forceMount) setShouldRender(true);
  }, [forceMount]);

  useEffect(() => {
    if (shouldRender) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldRender(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { rootMargin: '100px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shouldRender]);

  return (
    <div id={id} ref={ref} style={{ minHeight: shouldRender ? undefined : minHeight }}>
      {shouldRender ? (
        <Suspense fallback={<div style={{ minHeight }} />}>{children}</Suspense>
      ) : null}
    </div>
  );
}

export default function Home() {
  const location = useLocation();
  const navigate = useNavigate();
  const [consentOpen, setConsentOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const hasHashNavigation = Boolean(location.hash);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.slice(1);
    const scrollTarget = () => {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    scrollTarget();
    const timer = setTimeout(scrollTarget, 100);
    return () => clearTimeout(timer);
  }, [location.hash, location.pathname]);

  const handleGetStarted = () => {
    // If already consented (soft gate), skip modal
    if (localStorage.getItem('mt_landing_consent') === 'true') {
      navigate('/register');
      return;
    }
    setConsentOpen(true);
  };

  return (
    <div className="bg-background text-foreground font-sans">
      {/* Hero Section with Clean Typography Hierarchy */}
      <section className="relative flex min-h-[88vh] items-center justify-center overflow-hidden px-6 py-16 sm:py-24 lg:px-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-center text-center">
          
          {/* Eyebrow Badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-primary shadow-2xs">
            <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
            Peer-to-Peer Lending Marketplace
          </div>

          {/* Main Headline with Neo-Grotesque Typography */}
          <h1 className="mt-6 max-w-4xl text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-[-0.035em] text-foreground leading-[1.08]">
            Connecting Trust.
            <span className="block text-primary mt-1">
              Empowering Every Loan.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="mt-6 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed">
            Whether you're looking to borrow or lend, MT Pocket helps verified
            individuals connect, negotiate, and build trusted financial
            relationships—all without handling your money.
          </p>

          {/* Call to Actions */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row w-full sm:w-auto">
            <button
              onClick={handleGetStarted}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-primary px-8 py-3.5 text-sm font-bold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:scale-[1.02] hover:bg-primary/95 cursor-pointer"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <Link
              to="/marketplace"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-full border border-border bg-card px-8 py-3.5 text-sm font-bold text-foreground transition-all hover:border-primary/50 hover:text-primary shadow-2xs cursor-pointer"
            >
              Explore Marketplace
            </Link>
          </div>

          {/* Trust Indicators */}
          <ul
            className="mt-10 flex flex-wrap items-center justify-center gap-2.5"
            aria-label="Trust indicators"
          >
            {trustItems.map((item) => (
              <TrustBadge key={item} label={item} />
            ))}
          </ul>
        </div>
      </section>

      <DeferredSection minHeight="220px" forceMount={hasHashNavigation}>
        <WhyTrust />
      </DeferredSection>

      <DeferredSection id="how-it-works" minHeight="320px" forceMount={hasHashNavigation}>
        <HowItWorks />
      </DeferredSection>

      <DeferredSection id="what-we-offer" minHeight="360px" forceMount={hasHashNavigation}>
        <FeatureSection />
      </DeferredSection>

      <DeferredSection id="trust-safety" minHeight="320px" forceMount={hasHashNavigation}>
        <TrustSafetySection />
      </DeferredSection>

      <DeferredSection id="testimonials" minHeight="420px" forceMount={hasHashNavigation}>
        <Testimonials />
      </DeferredSection>

      <DeferredSection id="faq" minHeight="320px" forceMount={hasHashNavigation}>
        <FAQSection />
      </DeferredSection>

      <DeferredSection id="contact" minHeight="400px" forceMount={hasHashNavigation}>
        <ContactSection />
      </DeferredSection>

      {/* ⚠️ Step 0 Consent Modal — soft gate, not legally binding */}
      {consentOpen && (
        <Suspense fallback={null}>
          <ConsentCheckpointModal
            open={consentOpen}
            onAccept={() => {
              localStorage.setItem('mt_landing_consent', 'true');
              setConsentOpen(false);
              navigate('/register');
            }}
            onCancel={() => setConsentOpen(false)}
          />
        </Suspense>
      )}

      {/* Floating Scroll to Top Button */}
      {showScrollTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll to top"
          title="Scroll to top"
          className="fixed bottom-16 right-4 z-[1000] inline-flex items-center justify-center w-9 h-9 rounded-full border border-border bg-background text-foreground shadow-md hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all duration-200 cursor-pointer active:scale-95"
        >
          <ArrowUp size={16} />
        </button>
      )}
    </div>
  );
}