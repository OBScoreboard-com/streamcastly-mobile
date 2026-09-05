import {createContext, useContext} from 'react';

// AppNavigator owns whether the onboarding funnel is showing, and renders it
// ABOVE the navigator rather than as a route — so backing out of it (or
// finishing onto Login) doesn't fight the auth stack swap.
//
// This context is how a screen INSIDE the navigator (Login's "Create one")
// asks for the funnel back. Default no-op so a screen rendered outside the
// provider (tests, storybook) doesn't need it.
const StartOnboardingContext = createContext(() => {});

export const StartOnboardingProvider = StartOnboardingContext.Provider;

export function useStartOnboarding() {
  return useContext(StartOnboardingContext);
}
