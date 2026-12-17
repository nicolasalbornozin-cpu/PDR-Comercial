self.addEventListener('push', event => {
  let message;
  try {
    message = event.data?.json();
  } catch {
    message = null;
  }
  event.waitUntil(self.registration.showNotification(message?.title || 'Nuevo aviso de PDR Comercial', {
    body: message?.body || 'Abre la campana para leer el aviso.',
    icon: '/notification-icon.png',
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const address = new URL('/login?aviso=1', self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const windowClient of windows) {
      if (new URL(windowClient.url).origin === self.location.origin) {
        const page = await windowClient.navigate(address).catch(() => null);
        if (page) return page.focus();
      }
    }
    return self.clients.openWindow(address);
  })());
});
