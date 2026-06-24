import type { ReactNode } from "react";
import Navbar from "./Navbar";

interface LayoutProps {
  children: ReactNode;
  showNavbar?: boolean;
  showFooter?: boolean;
  footer?: ReactNode;
  className?: string;
}

export default function Layout({
  children,
  showNavbar = true,
  showFooter = false,
  footer,
  className,
}: LayoutProps) {
  return (
    <div className={"min-h-[100dvh] bg-bg-primary text-text-primary" + (className ? ` ${className}` : "")}>
      {showNavbar && <Navbar />}
      <main
        className="relative"
        style={{
          paddingTop: showNavbar ? 44 : 0,
          paddingBottom: showFooter ? 72 : 0,
        }}
      >
        {children}
      </main>
      {showFooter && footer && (
        <div className="fixed bottom-0 left-0 right-0 h-[72px] z-50 bg-bg-secondary/95 backdrop-blur-sm border-t border-border-default">
          {footer}
        </div>
      )}
    </div>
  );
}


