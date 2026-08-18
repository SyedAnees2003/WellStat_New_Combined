import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { fetchAll, pingBackend, defaultData, REFRESH_MS } from '@/lib/api';
import type { WellStatData } from '@/lib/api';

interface WellStatContextValue {
  data: WellStatData;
  live: boolean;
  lastUpdated: number | null;
}

const WellStatContext = createContext<WellStatContextValue>({
  data: defaultData,
  live: false,
  lastUpdated: null,
});

export function WellStatProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<WellStatData>(defaultData);
  const [live, setLive] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    const refresh = async () => {
      const isLive = await pingBackend();
      if (!mounted.current) return;
      setLive(isLive);
      const next = await fetchAll();
      if (!mounted.current) return;
      setData(next);
      setLastUpdated(Date.now());
    };

    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => {
      mounted.current = false;
      clearInterval(id);
    };
  }, []);

  return (
    <WellStatContext.Provider value={{ data, live, lastUpdated }}>
      {children}
    </WellStatContext.Provider>
  );
}

export function useWellStat(): WellStatContextValue {
  return useContext(WellStatContext);
}
