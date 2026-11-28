/* Imported by the generated service worker: tapping a reminder opens the calendar on that day. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const date = event.notification.data && event.notification.data.date;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if ('focus' in c) {
          c.postMessage({ type: 'open-calendar', date });
          return c.focus();
        }
      }
      return self.clients.openWindow(`./?cal=${date || ''}`);
    })(),
  );
});
