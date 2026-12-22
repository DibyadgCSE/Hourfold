import { ToastProvider } from "@/components/toast";
import { AppFrame } from "./app-frame";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppFrame>{children}</AppFrame>
    </ToastProvider>
  );
}
