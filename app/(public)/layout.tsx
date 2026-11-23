import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { AuthModalProvider } from "@/components/auth/AuthModalContext";
import AuthModal from "@/components/auth/AuthModal";
import SmoothScrollProvider from "@/components/providers/SmoothScrollProvider";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SmoothScrollProvider>
      <AuthModalProvider>
        <Navbar />
        <div className="flex-1">{children}</div>
        <div className="pb-16 md:pb-0">
          <Footer />
        </div>
        <AuthModal />
      </AuthModalProvider>
    </SmoothScrollProvider>
  );
}