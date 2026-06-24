import { cn } from "@/lib/utils";

interface FooterProps {
  className?: string;
  children?: React.ReactNode;
}

export default function Footer({ className, children }: FooterProps) {
  return (
    <footer
      className={cn(
        "fixed bottom-0 left-0 right-0 h-[72px] z-50",
        "bg-bg-secondary/95 backdrop-blur-sm border-t border-border-default",
        className
      )}
    >
      {children}
    </footer>
  );
}


