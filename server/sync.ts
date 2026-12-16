import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import config from '../firebase-applet-config.json' with { type: 'json' };
import { createServer } from './collaboration';

const app = initializeApp({ projectId: config.projectId });
const server = createServer(
  getFirestore(app, config.firestoreDatabaseId),
  (token) => getAuth(app).verifyIdToken(token, true),
  Number(process.env.PORT || 1234),
);
await server.listen();
console.log('TimeLoom sync', server.webSocketURL);
