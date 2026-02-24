import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import Settings, { loadSettings } from "./Settings";

type Status = "unknown" | "checking" | "active" | "starting" | "inactive";

interface ServiceState {
  port: number;
  name: string;
  status: Status;
  message?: string;
}

const SERVICES: ServiceState[] = [
  { port: 3306, name: "MySQL", status: "unknown" },
  { port: 8080, name: "Backend API", status: "unknown" },
  { port: 8888, name: "Next.js", status: "unknown" },
];

const STATUS_COLORS: Record<Status, string> = {
  unknown: "bg-gray-400",
  checking: "bg-yellow-400 animate-pulse",
  active: "bg-green-500",
  starting: "bg-blue-500 animate-pulse",
  inactive: "bg-red-500",
};

function StatusDot({ status }: { status: Status }) {
  return (
    <span
      className={`inline-block w-3 h-3 rounded-full mr-3 ${STATUS_COLORS[status]}`}
    />
  );
}

export default function App() {
  const [services, setServices] = useState<ServiceState[]>(SERVICES);
  const [showSettings, setShowSettings] = useState(false);
  const [backendPath, setBackendPath] = useState("");
  const [frontendPath, setFrontendPath] = useState("");
  const [activating, setActivating] = useState(false);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const browserOpenedRef = useRef(false);

  const updateService = useCallback(
    (port: number, update: Partial<ServiceState>) => {
      setServices((prev) =>
        prev.map((s) => (s.port === port ? { ...s, ...update } : s))
      );
    },
    []
  );

  const checkPort = useCallback(
    async (port: number): Promise<boolean> => {
      try {
        return await invoke<boolean>("check_port", { port });
      } catch {
        return false;
      }
    },
    []
  );

  const checkAllPorts = useCallback(async () => {
    const results = await Promise.all(
      SERVICES.map(async (s) => {
        const active = await checkPort(s.port);
        return { port: s.port, active };
      })
    );

    let allActive = true;
    for (const r of results) {
      if (r.active) {
        updateService(r.port, { status: "active", message: undefined });
      } else {
        allActive = false;
      }
    }
    return allActive;
  }, [checkPort, updateService]);

  const openBrowser = useCallback(async () => {
    if (browserOpenedRef.current) return;
    browserOpenedRef.current = true;
    try {
      await invoke("open_browser", { url: "http://localhost:8888" });
    } catch (e) {
      console.error("Failed to open browser:", e);
    }
  }, []);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    setActivating(false);
  }, []);

  const startPolling = useCallback(() => {
    if (pollingRef.current) return;
    pollingRef.current = setInterval(async () => {
      const allActive = await checkAllPorts();
      if (allActive) {
        stopPolling();
        openBrowser();
      }
    }, 2000);
  }, [checkAllPorts, stopPolling]);

  useEffect(() => {
    loadSettings().then(({ backendPath: bp, frontendPath: fp }) => {
      if (bp) setBackendPath(bp);
      if (fp) setFrontendPath(fp);
    });
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, []);

  const handleActivate = async () => {
    setActivating(true);
    browserOpenedRef.current = false;

    // Set all to checking
    setServices((prev) =>
      prev.map((s) => ({ ...s, status: "checking" as Status, message: undefined }))
    );

    // Check all ports in parallel
    const results = await Promise.all(
      SERVICES.map(async (s) => {
        const active = await checkPort(s.port);
        return { port: s.port, active };
      })
    );

    for (const r of results) {
      if (r.active) {
        updateService(r.port, { status: "active" });
      } else {
        // Handle inactive ports
        if (r.port === 3306) {
          updateService(r.port, {
            status: "inactive",
            message: "MySQL is not running. Please start it manually.",
          });
        } else if (r.port === 8080) {
          if (!backendPath) {
            updateService(r.port, {
              status: "inactive",
              message: "Backend path not configured. Check Settings.",
            });
          } else {
            updateService(r.port, { status: "starting" });
            try {
              await invoke("run_command", {
                command: "./run",
                args: [] as string[],
                cwd: backendPath,
              });
            } catch (e) {
              updateService(r.port, {
                status: "inactive",
                message: `Failed to start: ${e}`,
              });
            }
          }
        } else if (r.port === 8888) {
          if (!frontendPath) {
            updateService(r.port, {
              status: "inactive",
              message: "Frontend path not configured. Check Settings.",
            });
          } else {
            updateService(r.port, { status: "starting" });
            try {
              await invoke("run_command", {
                command: "npx",
                args: ["next", "start", "-p", "8888"],
                cwd: frontendPath,
              });
            } catch (e) {
              updateService(r.port, {
                status: "inactive",
                message: `Failed to start: ${e}`,
              });
            }
          }
        }
      }
    }

    // Check if all are already active
    const allAlreadyActive = results.every((r) => r.active);
    if (allAlreadyActive) {
      setActivating(false);
      openBrowser();
    } else {
      startPolling();
    }
  };

  const handleSettingsSaved = (backend: string, frontend: string) => {
    setBackendPath(backend);
    setFrontendPath(frontend);
    setShowSettings(false);
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-8">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold">Port Manager</h1>
          <button
            onClick={() => setShowSettings(true)}
            className="text-gray-400 hover:text-white transition-colors"
            title="Settings"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-6 w-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          </button>
        </div>

        <div className="bg-gray-800 rounded-lg p-6 mb-6">
          <ul className="space-y-4">
            {services.map((s) => (
              <li key={s.port} className="flex items-center">
                <StatusDot status={s.status} />
                <div>
                  <span className="font-medium">
                    {s.name}{" "}
                    <span className="text-gray-400 text-sm">:{s.port}</span>
                  </span>
                  {s.message && (
                    <p className="text-sm text-yellow-400 mt-1">{s.message}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <button
          onClick={handleActivate}
          disabled={activating}
          className={`w-full py-3 px-6 rounded-lg font-semibold text-lg transition-colors ${
            activating
              ? "bg-gray-600 cursor-not-allowed"
              : "bg-blue-600 hover:bg-blue-700"
          }`}
        >
          {activating ? "Activating..." : "Activate"}
        </button>
      </div>

      {showSettings && (
        <Settings
          initialBackendPath={backendPath}
          initialFrontendPath={frontendPath}
          onSave={handleSettingsSaved}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
