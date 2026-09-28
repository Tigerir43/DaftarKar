import { useEffect, useMemo, useState } from 'react';
import { RouterProvider } from 'react-router';
import { DirectionProvider } from '@radix-ui/react-direction';
import * as Tooltip from '@radix-ui/react-tooltip';
import { Toaster } from 'sonner';
import { useData, useSettings } from '@/store/data';
import { boot } from '@/app/boot';
import { createRouter } from '@/app/routes';
import { ThemeSync } from '@/app/ThemeSync';
import { toUserMessage } from '@/lib/errors';
import { ErrorState, LoadingState } from '@/components/ui/States';

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-3xl">
        <div className="mb-6 flex items-center justify-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xl font-black text-white">د</span>
          <span className="text-lg font-bold">دفتر کار</span>
        </div>
        <LoadingState label="در حال بارگذاری اطلاعات…" />
      </div>
    </div>
  );
}

export default function App() {
  const [bootError, setBootError] = useState<string | null>(null);
  const ready = useData((s) => s.ready);
  const dataError = useData((s) => s.error);
  const settings = useSettings();
  const router = useMemo(() => createRouter(), []);

  useEffect(() => {
    boot().catch((e) => setBootError(toUserMessage(e, 'راه‌اندازی پایگاه داده ممکن نشد. ممکن است مرورگر در حالت خصوصی باشد یا اجازه ذخیره‌سازی نداشته باشد.')));
  }, []);

  return (
    <DirectionProvider dir="rtl">
      <Tooltip.Provider delayDuration={400}>
        <ThemeSync />
        {bootError || dataError ? (
          <div className="grid min-h-dvh place-items-center">
            <ErrorState title="برنامه اجرا نشد" description={bootError ?? dataError} />
          </div>
        ) : !ready ? (
          <Splash />
        ) : (
          // re-render everything when number formatting preferences change
          <RouterProvider key={`${settings.digitStyle}-${settings.currencyLabel}-${settings.dateFormat}`} router={router} />
        )}
        <Toaster theme={settings.theme} dir="rtl" position="bottom-center" richColors closeButton mobileOffset={{ bottom: 92 }} toastOptions={{ style: { fontFamily: 'inherit' } }} />
      </Tooltip.Provider>
    </DirectionProvider>
  );
}
