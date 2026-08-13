import {createContext, useContext} from 'react';

// AppNavigator owns whether the onboarding funnel is showing, and renders it
// ABOVE the navigator rather than as a route — signing up mid-funnel flips
// `user`, which swaps the whole stack, and a funnel living inside that stack
// would be unmounted before the user ever reached its last three steps.
//
// This context is how a screen INSIDE the navigator (Login's "Create one")
// asks for the funnel back. Default no-op so a screen rendered outside the
// provider (tests, storybook) doesn't need it.
const StartOnboardingContext = createContext(() => {});

export const StartOnboardingProvider = StartOnboardingContext.Provider;

export function useStartOnboarding() {
  return useContext(StartOnboardingContext);
}
