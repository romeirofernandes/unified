import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import FeedbackLoop from "@/components/landing/FeedbackLoop";
import Outcomes from "@/components/landing/Outcomes";
import Install from "@/components/landing/Install";
import Footer from "@/components/landing/Footer";

export default function Landing() {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-background text-foreground">
      <a className="sr-only z-50 rounded-lg bg-popover p-3 text-foreground shadow-(--shadow-control) focus:not-sr-only focus:fixed focus:left-4 focus:top-4" href="#main-content">Skip to content</a>
      <Navbar />
      <div className="px-3 sm:px-6">
        <div className="rails mx-auto w-full max-w-[1152px] px-[2px]">
          <main id="main-content">
            <Hero />
            <FeedbackLoop />
            <div className="rule" />
            <Outcomes />
            <div className="rule" />
            <Install />
            <div className="rule" />
          </main>
          <Footer />
        </div>
      </div>
    </div>
  );
}
