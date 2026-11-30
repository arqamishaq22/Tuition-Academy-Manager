"use client";

import { createContext, useContext, useState, useCallback, useMemo } from "react";
import Toast from "@/components/ui/Toast";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toastState, setToastState] = useState({
    isOpen: false,
    type: "info",
    title: "",
    message: "",
  });

  const showToast = useCallback(({ type = "info", title, message, duration = 4000 }) => {
    setToastState({
      isOpen: true,
      type,
      title,
      message,
    });

    if (duration > 0) {
      setTimeout(() => {
        setToastState((prev) => ({ ...prev, isOpen: false }));
      }, duration);
    }
  }, []);

  const hideToast = useCallback(() => {
    setToastState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const success = useCallback((message, title = "Success") => {
    showToast({ type: "success", title, message: String(message || "") });
  }, [showToast]);

  const error = useCallback((message, title = "Error") => {
    showToast({ type: "error", title, message: String(message || "") });
  }, [showToast]);

  const warning = useCallback((message, title = "Warning") => {
    showToast({ type: "warning", title, message: String(message || "") });
  }, [showToast]);

  const info = useCallback((message, title = "Info") => {
    showToast({ type: "info", title, message: String(message || "") });
  }, [showToast]);

  const showSuccess = useCallback((titleOrMsg, msgOrTitle) => {
    if (msgOrTitle) {
      showToast({ type: "success", title: String(titleOrMsg), message: String(msgOrTitle) });
    } else {
      showToast({ type: "success", title: "Success", message: String(titleOrMsg || "") });
    }
  }, [showToast]);

  const showError = useCallback((titleOrMsg, msgOrTitle) => {
    if (msgOrTitle) {
      showToast({ type: "error", title: String(titleOrMsg), message: String(msgOrTitle) });
    } else {
      showToast({ type: "error", title: "Error", message: String(titleOrMsg || "") });
    }
  }, [showToast]);

  const showWarning = useCallback((titleOrMsg, msgOrTitle) => {
    if (msgOrTitle) {
      showToast({ type: "warning", title: String(titleOrMsg), message: String(msgOrTitle) });
    } else {
      showToast({ type: "warning", title: "Warning", message: String(titleOrMsg || "") });
    }
  }, [showToast]);

  const showInfo = useCallback((titleOrMsg, msgOrTitle) => {
    if (msgOrTitle) {
      showToast({ type: "info", title: String(titleOrMsg), message: String(msgOrTitle) });
    } else {
      showToast({ type: "info", title: "Info", message: String(titleOrMsg || "") });
    }
  }, [showToast]);

  const toast = useMemo(
    () => ({
      success,
      error,
      warning,
      info,
      showSuccess,
      showError,
      showWarning,
      showInfo,
      hide: hideToast,
    }),
    [success, error, warning, info, showSuccess, showError, showWarning, showInfo, hideToast]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <Toast
        isOpen={toastState.isOpen}
        onClose={hideToast}
        type={toastState.type}
        title={toastState.title}
        message={toastState.message}
      />
    </ToastContext.Provider>
  );
}

const noopToast = {
  success: (msg, title) => console.log("[Toast Success]", title, msg),
  error: (msg, title) => console.error("[Toast Error]", title, msg),
  warning: (msg, title) => console.warn("[Toast Warning]", title, msg),
  info: (msg, title) => console.info("[Toast Info]", title, msg),
  showSuccess: (t, m) => console.log("[Toast Success]", t, m),
  showError: (t, m) => console.error("[Toast Error]", t, m),
  showWarning: (t, m) => console.warn("[Toast Warning]", t, m),
  showInfo: (t, m) => console.info("[Toast Info]", t, m),
  hide: () => {},
};

export function useToast() {
  const context = useContext(ToastContext);
  return context || noopToast;
}

export default ToastContext;

