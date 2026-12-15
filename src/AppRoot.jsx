import React, { StrictMode } from 'react';

import App from './App.tsx';
import { ThemeProvider } from './designSystem/ThemeProvider.tsx';
import { AppDialogProvider } from './hooks/useAppDialog.tsx';
import RuntimeErrorBoundary from './components/errorBoundaries/RuntimeErrorBoundary.jsx';

export default function AppRoot() {
  return (
    <StrictMode>
      <ThemeProvider>
        <AppDialogProvider>
          <RuntimeErrorBoundary level="page">
            <App />
          </RuntimeErrorBoundary>
        </AppDialogProvider>
      </ThemeProvider>
    </StrictMode>
  );
}
