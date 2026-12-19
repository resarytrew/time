import { getFirestore } from 'firebase/firestore';
import { app } from './firebaseApp';
import firebaseConfig from '../firebase-applet-config.json';

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function toUserMessage(operationType: OperationType): string {
  switch (operationType) {
    case OperationType.GET:
    case OperationType.LIST:
      return 'Не удалось загрузить данные. Проверьте доступ и подключение к интернету.';
    case OperationType.CREATE:
    case OperationType.UPDATE:
    case OperationType.WRITE:
      return 'Не удалось сохранить изменения. Проверьте права доступа и подключение к интернету.';
    case OperationType.DELETE:
      return 'Не удалось удалить данные. Проверьте права доступа и подключение к интернету.';
    default:
      return 'Произошла ошибка при обращении к облачному хранилищу.';
  }
}

export function handleFirestoreError(error: unknown, operation: OperationType): never {
  const code = error instanceof Error && 'code' in error ? error.code : 'unknown';
  console.error('Firestore', { operation, code });
  throw new Error(toUserMessage(operation));
}
