
import { Toaster } from "sonner";
import { Link } from "react-router-dom";
import DesignLabStudio from '@/components/design-lab-v2/DesignLabStudio';

const DesignLab = () => {
  return (
    <div className="min-h-screen bg-[#f5f5f7] text-black">
      <Toaster position="bottom-right" closeButton />

      <header className="sticky top-0 z-50 border-b border-black/10 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/" aria-label="UniformConnect home">
              <img
                src="/lovable-uploads/7b06a816-98dc-4284-9f22-f5f23c2e2494.png"
                alt="UniformConnect"
                className="h-9 w-auto"
              />
            </Link>
            <span className="hidden h-5 w-px bg-black/15 sm:block" />
            <span className="hidden text-[13px] font-medium tracking-[-0.01em] sm:block">Design Lab</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link to="/" className="px-2 text-[13px] text-[#6e6e73] transition-colors hover:text-black">Exit studio</Link>
            <Link to="/contact-us" className="inline-flex min-h-10 items-center rounded-full bg-black px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#2b2b2b] sm:px-5">Talk to our team</Link>
          </div>
        </div>
      </header>

      <main>
        <div className="mx-auto max-w-[1600px] py-3 sm:px-4 sm:py-4">
          <DesignLabStudio />
        </div>
      </main>
    </div>
  );
};

export default DesignLab;
