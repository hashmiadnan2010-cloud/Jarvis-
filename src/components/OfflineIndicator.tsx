import React, { useEffect, useState } from 'react';
import { getLiveDeviceContext, isAndroidNativeApp } from '../utils/androidBridge';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    const ctx = getLiveDeviceContext();
    return ctx.networkConnected !== false;
  });

  useEffect(() => {
    const syncNetworkState = () => {
      const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (!browserOnline) {
        setIsOnline(false);
        return;
      }
      if (isAndroidNativeApp()) {
        const ctx = getLiveDeviceContext();
        if (typeof ctx.networkConnected === 'boolean') {
          setIsOnline(ctx.networkConnected);
          return;
        }
      }
      setIsOnline(true);
    };

    syncNetworkState();
    window.addEventListener('online', syncNetworkState);
    window.addEventListener('offline', syncNetworkState);
    const pollId = window.setInterval(syncNetworkState, 5000);

    return () => {
      window.removeEventListener('online', syncNetworkState);
      window.removeEventListener('offline', syncNetworkState);
      window.clearInterval(pollId);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center gap-2.5 rounded-lg bg-amber-500/95 border border-amber-300 px-3 py-2 text-xs font-mono text-black shadow-lg">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-black animate-pulse" />
      <div className="leading-tight">
        <div className="font-bold tracking-wide">OFFLINE MODE ACTIVE</div>
        <div className="text-[11px] font-semibold opacity-90">
          Apps • Calls • Alarms • Routines • WhatsApp • Unlock READY (Google needs Net)
        </div>
      </div>
    </div>
  );
};
