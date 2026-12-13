export function formatFirestoreError(err: unknown, fallback: string): string {
  const error = err as { code?: string; message?: string };
  const code = error?.code ?? '';

  switch (code) {
    case 'permission-denied':
      return `${fallback} [permission-denied]: Firestore rechazó la operación por las reglas de seguridad. Publica el archivo firestore.rules en Firebase Console → Firestore Database → Reglas.`;
    case 'not-found':
      return `${fallback} [not-found]: No se encontró la base de datos "(default)" de Cloud Firestore. Verifica que la hayas creado en Firebase Console → Firestore Database.`;
    case 'unavailable':
      return `${fallback} [unavailable]: No se pudo conectar con Firestore (sin conexión, bloqueador de red o base de datos no inicializada).`;
    case 'failed-precondition':
      return `${fallback} [failed-precondition]: ${error?.message || 'Falta un índice o condición previa en Firestore.'}`;
    case 'invalid-argument':
      return `${fallback} [invalid-argument]: ${error?.message || 'Argumento inválido al consultar Firestore.'}`;
    case 'unauthenticated':
      return `${fallback} [unauthenticated]: Debes iniciar sesión como administrador en Firebase Authentication.`;
    default:
      if (code || error?.message) {
        return `${fallback} [${code || 'error'}]: ${error?.message ?? ''}`.trim();
      }
      return fallback;
  }
}
