// Mahalle Hayatı bildirim çalışanı: sunucudan gelen Web Push'u gösterir, dokununca oyunu açar.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { metin: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.baslik || "Mahalle Hayatı", {
    body: d.metin || "", icon: "./ikon-192.png?v=2", badge: "./ikon-192.png?v=2", tag: d.etiket || "esnaf", renotify: true,
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Bildirimdeki adres eski olabilir (oyun 27 Aralık 2026'da taşındı); hep bu çalışanın kendi adresini aç
  const url = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => {
    for (const c of l) if (c.url.includes("/sehir") && "focus" in c) return c.focus();
    return self.clients.openWindow(url);
  }));
});
