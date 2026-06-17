import React from 'react';
import {Backdrop} from '../../components/ui';

// The auth screens' immersive backdrop — a thin wrapper over the shared
// Backdrop primitive in its strongest ("auth") variant. Kept as a named
// component so the auth screens read clearly and so the variant lives in
// one place.
export default function AuthBackdrop() {
  return <Backdrop variant="auth" />;
}
