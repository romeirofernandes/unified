import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import ReportStory from "@/components/landing/ReportStory";
import Outcomes from "@/components/landing/Outcomes";
import Install from "@/components/landing/Install";
import Footer from "@/components/landing/Footer";

export default function Landing() {
  return (
    <ReactLenis root options={{ lerp: 0.14 }}>
      <div className="min-h-screen w-full overflow-x-clip bg-[#f4f3ee] font-sans text-[#24231f] dark:bg-[#141413] dark:text-[#f4f1e9]">
        <a className="sr-only z-50 rounded-lg bg-white p-3 text-[#24231f] focus:not-sr-only focus:fixed focus:left-4 focus:top-4" href="#main-content">Skip to content</a>
        <Navbar />
        <main id="main-content">
          <Hero />
          <ReportStory />
          <Outcomes />
          <Install />
        </main>
        <Footer />
      </div>
    </ReactLenis>
  );
}
