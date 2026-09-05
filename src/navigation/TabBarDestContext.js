import React, {createContext, useCallback, useContext, useMemo, useRef, useState} from 'react';

// The Camera tab offers destination logos by growing the docked tab bar,
// rather than drawing a second frosted section above it. Go Live publishes
// whether that offer is live; the bar reads it. A ref carries the tap
// handler so connecting does not rebuild the bar's identity.

const noop = () => {};

const TabBarDestContext = createContext({
  visible: false,
  connectingId: null,
  pick: noop,
  setDestOffer: noop,
});

export function TabBarDestProvider({children}) {
  const [visible, setVisible] = useState(false);
  const [connectingId, setConnectingId] = useState(null);
  const onPickRef = useRef(null);

  const setDestOffer = useCallback(next => {
    if (next.visible !== undefined) setVisible(!!next.visible);
    if (next.connectingId !== undefined) setConnectingId(next.connectingId);
    if (next.onPick !== undefined) onPickRef.current = next.onPick;
  }, []);

  const pick = useCallback(p => onPickRef.current?.(p), []);

  const value = useMemo(
    () => ({visible, connectingId, pick, setDestOffer}),
    [visible, connectingId, pick, setDestOffer],
  );

  return (
    <TabBarDestContext.Provider value={value}>{children}</TabBarDestContext.Provider>
  );
}

export function useTabBarDest() {
  return useContext(TabBarDestContext);
}
