import { useEffect } from "react";
import { checkHealth } from "../../api/health";
import { useConnectionStore } from "../../state/connectionStore";

/**
 * Carries forward the M1 backend health check. Relocated from the
 * center of the page (M1's placeholder screen) into a small footer
 * indicator now that the notebook UI is the main view.
 */
export function BackendStatus() {
  const { status, setStatus } = useConnectionStore();

  useEffect(() => {
    setStatus("checking");
    checkHealth()
      .then((res) => setStatus("connected", res.status))
      .catch((err: Error) => setStatus("error", err.message));
  }, [setStatus]);

  const dotColor =
    status === "connected" ? "bg-green-500" : status === "error" ? "bg-red-500" : "bg-gray-300";

  return (
    <div className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500" title="Backend connection status">
      <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      Backend: {status}
    </div>
  );
}
