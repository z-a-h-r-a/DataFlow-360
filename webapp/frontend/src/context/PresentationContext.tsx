import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface PresentationContextValue {
  presentation: boolean;
  setPresentation: (value: boolean) => void;
  toggle: () => void;
}

const PresentationContext = createContext<PresentationContextValue | null>(null);

export function PresentationProvider({ children }: { children: ReactNode }) {
  const [presentation, setPresentation] = useState(false);
  const value = useMemo(
    () => ({ presentation, setPresentation, toggle: () => setPresentation((v) => !v) }),
    [presentation],
  );
  return (
    <PresentationContext.Provider value={value}>
      {children}
    </PresentationContext.Provider>
  );
}

export function usePresentation(): PresentationContextValue {
  const ctx = useContext(PresentationContext);
  if (!ctx) throw new Error("usePresentation must be used within PresentationProvider");
  return ctx;
}
