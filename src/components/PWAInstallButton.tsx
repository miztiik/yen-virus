import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-xl border-2 border-[#163042] bg-[#FFE885] px-4 py-2 text-sm font-bold text-[#163042] shadow-[0_3px_0_#163042] transition-transform hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Install Offline App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#163042] bg-white px-4 py-2 text-sm font-bold text-[#163042] shadow-[0_3px_0_#163042] transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Install on iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#163042]/60 p-4">
            <div className="w-full max-w-sm rounded-2xl border-2 border-[#163042] bg-[#FFFDF7] p-6 shadow-[0_8px_0_#163042]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-[#163042]">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  aria-label="Close install instructions"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1.5 text-[#163042] hover:bg-[#E6F7F4] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#355368]">
                <li>1. Tap the <strong>Share</strong> button in the Safari toolbar.</li>
                <li>2. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl border-2 border-[#163042] bg-[#2B95FF] py-2 text-sm font-bold text-white shadow-[0_3px_0_#163042] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
