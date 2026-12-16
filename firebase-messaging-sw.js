importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: "AIzaSyCoWMsQsRPj9ZGy7qMHJHR9AFS0YawIg9M",
    authDomain: "pico-y-placa-pasto-15969.firebaseapp.com",
    projectId: "pico-y-placa-pasto-15969",
    storageBucket: "pico-y-placa-pasto-15969.firebasestorage.app",
    messagingSenderId: "185855963165",
    appId: "1:185855963165:web:6568b581d1027510eb96f4"
});

const messaging = firebase.messaging();

// Muestra la notificación cuando la app está cerrada o en segundo plano
messaging.onBackgroundMessage((payload) => {
    const titulo = payload.notification.title || 'Pico y Placa Pasto';
    const opciones = {
        body: payload.notification.body,
        vibrate: [200, 100, 200]
    };
    self.registration.showNotification(titulo, opciones);
});

// Abre la app al tocar la notificación
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        clients.openWindow('./index.html')
    );
});