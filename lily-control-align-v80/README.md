# Lilypad OS

PWA infantil con escritorio tipo sistema operativo, asistente Lily, apps funcionales y backend realtime para The Pond y Chat.

## Ejecutar

```powershell
pnpm install
pnpm start
```

Abre `http://localhost:3000`.

Si `node` no esta en PATH dentro de Codex, puedes usar el Node embebido:

```powershell
& "C:\Users\Usuario\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" server.js
```

## Mundo en linea

The Pond y Chat no son solo simulacion del navegador: usan Express + Socket.IO + almacenamiento persistente en `data/db.json`. Todos los dispositivos que abran la misma URL del servidor comparten cuentas, publicaciones, chats, notificaciones y presencia.

Para que sea publico, despliega esta carpeta en un servidor Node con HTTPS. Para produccion infantil real, conecta una base de datos gestionada, almacenamiento de imagenes externo, moderacion, permisos parentales y politicas de privacidad.

## PWA

Incluye `manifest.webmanifest`, service worker offline, iconos instalables y cache de recursos principales.