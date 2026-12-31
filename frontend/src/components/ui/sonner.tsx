import { Toaster as Sonner } from 'sonner';

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-center"
      richColors
      closeButton
      toastOptions={{
        className: 'border border-border bg-popover text-popover-foreground',
      }}
    />
  );
}
