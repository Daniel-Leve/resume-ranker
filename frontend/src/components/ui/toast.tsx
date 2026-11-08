import * as React from "react";
import { cn } from "@/lib/utils";

interface ToastProps {
  id: string;
  title?: string;
  description?: string;
  variant?: "default" | "destructive" | "success";
  onDismiss: (id: string) => void;
}

interface ToastState extends Omit<ToastProps, "onDismiss"> {}

type ToastContextType = {
  toast: (props: Omit<ToastState, "id">) => void;
};

const ToastContext = React.createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = React.useState<ToastState[]>([]);

  const toast = React.useCallback((props: Omit<ToastState, "id">) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { ...props, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const handleDismiss = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col space-y-2 max-w-md w-full pointer-events-none p-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              "pointer-events-auto rounded-2xl border p-4 shadow-xl transition-all duration-300 animate-in slide-in-from-bottom-5",
              t.variant === "destructive"
                ? "bg-destructive text-destructive-foreground border-destructive/20"
                : t.variant === "success"
                ? "bg-emerald-600 text-white border-emerald-500"
                : "bg-card text-card-foreground border-border"
            )}
          >
            {t.title && <h5 className="font-bold text-sm leading-tight">{t.title}</h5>}
            {t.description && <p className="text-xs mt-1 leading-relaxed opacity-90">{t.description}</p>}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = React.useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider");
  return context;
};
