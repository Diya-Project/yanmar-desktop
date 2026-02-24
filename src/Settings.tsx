import { useState, useEffect } from "react";
import { load } from "@tauri-apps/plugin-store";

interface SettingsProps {
  initialBackendPath: string;
  initialFrontendPath: string;
  onSave: (backendPath: string, frontendPath: string) => void;
  onClose: () => void;
}

const STORE_NAME = "settings.json";

export async function loadSettings(): Promise<{
  backendPath: string;
  frontendPath: string;
}> {
  try {
    const store = await load(STORE_NAME);
    const backendPath = ((await store.get("backendPath")) as string) || "";
    const frontendPath = ((await store.get("frontendPath")) as string) || "";
    return { backendPath, frontendPath };
  } catch {
    return { backendPath: "", frontendPath: "" };
  }
}

export default function Settings({
  initialBackendPath,
  initialFrontendPath,
  onSave,
  onClose,
}: SettingsProps) {
  const [backendPath, setBackendPath] = useState(initialBackendPath);
  const [frontendPath, setFrontendPath] = useState(initialFrontendPath);

  useEffect(() => {
    loadSettings().then(({ backendPath: bp, frontendPath: fp }) => {
      if (!initialBackendPath && bp) setBackendPath(bp);
      if (!initialFrontendPath && fp) setFrontendPath(fp);
    });
  }, [initialBackendPath, initialFrontendPath]);

  const handleSave = async () => {
    try {
      const store = await load(STORE_NAME);
      await store.set("backendPath", backendPath);
      await store.set("frontendPath", frontendPath);
      await store.save();
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
    onSave(backendPath, frontendPath);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
        <h2 className="text-xl font-bold mb-6">Settings</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">
              Backend Path (for ./run)
            </label>
            <input
              type="text"
              value={backendPath}
              onChange={(e) => setBackendPath(e.target.value)}
              placeholder="/path/to/backend"
              className="w-full bg-gray-700 rounded px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">
              Frontend Path (for next start)
            </label>
            <input
              type="text"
              value={frontendPath}
              onChange={(e) => setFrontendPath(e.target.value)}
              placeholder="/path/to/frontend"
              className="w-full bg-gray-700 rounded px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded bg-gray-700 hover:bg-gray-600 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 transition-colors font-semibold"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
