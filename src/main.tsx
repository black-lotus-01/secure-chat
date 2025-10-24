import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Next-themes ThemeProvider is used to manage light/dark/system themes by
// toggling a `class` attribute on the root element. This wrapper ensures
// that calls to `useTheme()` inside the component tree work correctly.
import { ThemeProvider } from 'next-themes';

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <ThemeProvider defaultTheme="system" attribute="class">
      <App />
    </ThemeProvider>
  );
}
