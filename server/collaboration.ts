import { Server } from '@hocuspocus/server';
import type { Firestore, DocumentSnapshot } from 'firebase-admin/firestore';
import { type Story } from '../src/types/timeline';
import { lessonSchema } from '../src/domain/timeline/lesson';
import { allowedStory, emptyLesson } from '../src/features/timeline-sharing/lesson';
import { storyDoc, applyText } from '../src/application/timeline/sharedText';

type Identity = { uid: string; exp: number; email_verified?: boolean };
type Access = { uid: string; expires: number; story?: Story; refs: FirebaseFirestore.DocumentReference[] };
const channel = /^([\w-]{1,128}):(?:presence|story:([\w-]{1,128}))$/;

function authorize(uid: string, docs: DocumentSnapshot[], requiresStory: boolean) {
  const [parent, member, session, card] = docs;
  if (!parent || !member) return false;
  const owner = parent.data()?.ownerId === uid;
  const story = card?.data() as Story | undefined;
  if (!parent.data()?.groupEditEnabled || (!owner && member.data()?.role !== 'editor')) return false;
  if (!requiresStory) return true;
  if (!story || !session) return false;
  if (owner) return true;
  const lesson = lessonSchema.safeParse(session.exists ? session.data() : emptyLesson);
  return lesson.success && allowedStory(lesson.data, uid, story);
}

// This service deliberately has no Admin write path. Edits use the participant's
// Firestore transaction so moderation, history and revocation stay authoritative.
export function createServer(db: Firestore, verify: (token: string) => Promise<Identity>, port = 1234) {
  return new Server<Access>({
    port,
    address: process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1',
    quiet: true,
    stopOnSignals: false,
    websocketOptions: { maxPayload: 524288 },
    async onAuthenticate({ documentName, token, connectionConfig }) {
      const match = channel.exec(documentName);
      if (!match) throw new Error('Invalid channel');
      const identity = await verify(token);
      if (!identity.email_verified || identity.exp * 1000 <= Date.now()) throw new Error('Unverified account');
      const [, id, storyId] = match;
      const parent = db.doc('timelines/' + id);
      const refs = [parent, parent.collection('editors').doc(identity.uid)];
      if (storyId)
        refs.push(parent.collection('lesson').doc('current'), parent.collection('stories').doc(storyId));
      else connectionConfig.readOnly = true;
      const docs = await db.getAll(...refs);
      if (!authorize(identity.uid, docs, !!storyId)) throw new Error('Access denied');
      return { uid: identity.uid, expires: identity.exp * 1000, refs, story: docs[3]?.data() };
    },
    async onLoadDocument({ context }) {
      if (context.story) return storyDoc(context.story);
    },
    async connected({ context, connection }) {
      const stop = () => connection.close();
      const expiry = setTimeout(
        () => connection.webSocket.close(4001, 'Token expired'),
        Math.max(0, context.expires - Date.now()),
      );
      const docs: DocumentSnapshot[] = [];
      const disposers = context.refs.map((ref, i) =>
        ref.onSnapshot((snap) => {
          docs[i] = snap;
          if (!context.refs.every((_, n) => docs[n])) return;
          if (!authorize(context.uid, docs, !!context.story)) {
            stop();
            return;
          }
          const state = docs[3]?.data()?.textState;
          if (state) {
            try {
              applyText(connection.document, state);
            } catch {
              stop();
            }
          }
        }, stop),
      );
      connection.onClose(() => {
        clearTimeout(expiry);
        for (const dispose of disposers) dispose();
      });
    },
    async beforeHandleAwareness({ states, context }) {
      for (const state of states.values())
        if (state.peer && typeof state.peer === 'object') state.peer.uid = context?.uid;
    },
    async beforeHandleMessage({ context, update }) {
      if (Date.now() >= context.expires || update.length > 524288) throw new Error('Expired or oversized message');
    },
  });
}
