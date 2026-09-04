
import Navbar from "@/components/Navbar";
import PageFooter from "@/components/PageFooter";
import { Toaster } from "sonner";
import DesignLabStudio from '@/components/design-lab-v2/DesignLabStudio';

const DesignLab = () => {
  return (
    <div className="min-h-screen flex flex-col bg-[#f5f6f8]">
      <Navbar />
      <Toaster position="bottom-right" closeButton richColors />
      
      <main className="flex-grow pt-24">
        <div className="mx-auto max-w-[1540px] px-3 py-4 sm:px-5 sm:py-6">
          <DesignLabStudio />
        </div>
      </main>

      <PageFooter />
    </div>
  );
};

export default DesignLab;
