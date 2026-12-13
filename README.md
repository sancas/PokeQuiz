# PokéQuiz — Pasapalabra Pokémon

Juego estilo **Pasapalabra (Rosco A–Z)** temático de Pokémon conectado a **Firebase (Cloud Firestore + Firebase Authentication)**, con panel administrativo CRUD de preguntas y **Top 10 diario por fecha** (además de vista semanal).

## Funcionalidades

- **Rosco A–Z (26 letras, 180 segundos)**:
  - Soporta preguntas del tipo **"Empieza por"** y **"Contiene la letra"**.
  - Tolerancia a mayúsculas, tildes y respuestas alternativas aceptadas.
  - Acciones **Responder** (`Enter`), **Pasapalabra** (`Esc`) y **Terminar**.
  - Resumen final con repaso de todas las letras y guardado automático del puntaje en el día actual (`YYYY-MM-DD`).
- **Top 10 por Fecha y Día + Vista Semanal**:
  - Cada partida se almacena en `leaderboards/{YYYY-MM-DD}/scores` según la fecha en que se jugó.
  - Selector de fecha, navegación día a día, historial de días con partidas registradas y pestaña de **Top 10 Semanal**.
  - Desempate automático: mayor cantidad de aciertos → menor cantidad de fallos → menor tiempo utilizado.
- **Panel Administrativo (CRUD) protegido con Firebase Auth**:
  - Inicio de sesión con correo y contraseña (Firebase Authentication).
  - Crear, editar, activar/desactivar, filtrar y eliminar preguntas en la colección `questions` de Firestore.
  - Mapa visual de cobertura A–Z para ver cuántas preguntas activas tiene cada letra.
  - Botón para cargar **30 preguntas iniciales de Pokémon (A–Z)** con un clic.

## Configuración de Firebase

1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/).
2. Activa **Cloud Firestore** (en modo producción o prueba).
3. Activa **Authentication → Sign-in method → Email/Password** y crea al menos un usuario administrador en la pestaña **Users**.
4. Copia `.env.example` a `.env` y rellena los valores de tu app web de Firebase:

```env
VITE_FIREBASE_API_KEY=tu_api_key
VITE_FIREBASE_AUTH_DOMAIN=tu_proyecto.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=tu_project_id
VITE_FIREBASE_STORAGE_BUCKET=tu_proyecto.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=tu_sender_id
VITE_FIREBASE_APP_ID=tu_app_id
```

5. Publica las reglas de seguridad incluidas en [`firestore.rules`](./firestore.rules) desde la pestaña **Firestore Database → Reglas** (o con `firebase deploy --only firestore:rules`).

## Ejecución local

```bash
npm install
npm run dev
```

Para compilar a producción:

```bash
npm run build
```
