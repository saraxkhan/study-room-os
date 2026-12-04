'use client';

import { useEffect, useState } from 'react';
import {
  atom,
  createPresenceStateDerivation,
  createTLStore,
  defaultShapeUtils,
  InstancePresenceRecordType,
  react,
  setUserPreferences,
  type TLInstancePresence,
  type TLRecord,
  type TLStore,
} from 'tldraw';
import type { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';

const YJS_ORIGIN = 'tldraw-yjs-sync';

/**
 * Bidirectional Yjs + Awareness binding for tldraw's TLStore.
 * Syncs document-scoped records (`document`, `page`, `shape`, `asset`, `binding`)
 * into `doc.getMap('tldraw')` and mirrors collaborator cursors via `provider.awareness`.
 */
export function useYjsStore({
  doc,
  provider,
  userInfo,
}: {
  doc: Y.Doc;
  provider: HocuspocusProvider | null;
  userInfo: { name: string; color: string };
}): TLStore | null {
  const [store] = useState<TLStore>(() =>
    createTLStore({
      shapeUtils: defaultShapeUtils,
    }),
  );

  const [ready, setReady] = useState(false);

  const [$user] = useState(() =>
    atom('userPreferences', {
      id: String(doc.clientID),
      name: userInfo.name,
      color: userInfo.color,
    }),
  );

  useEffect(() => {
    $user.set({
      id: String(doc.clientID),
      name: userInfo.name,
      color: userInfo.color,
    });
    setUserPreferences({
      id: String(doc.clientID),
      name: userInfo.name,
      color: userInfo.color,
    });
  }, [$user, userInfo.name, userInfo.color, doc.clientID]);

  useEffect(() => {
    if (!provider) {
      setReady(false);
      return;
    }

    const yRecords = doc.getMap<TLRecord>('tldraw');
    const unsubs: Array<() => void> = [];
    let isDisposed = false;

    const applyYRecordsToStore = () => {
      if (isDisposed) return;
      const incoming = Array.from(yRecords.values());
      if (incoming.length === 0) return;

      store.mergeRemoteChanges(() => {
        store.put(incoming);
      });
    };

    // Seed store once initial Yjs sync completes (or immediately if already synced).
    if (provider.isSynced) {
      applyYRecordsToStore();
      setReady(true);
    } else {
      const onSynced = () => {
        applyYRecordsToStore();
        if (!isDisposed) setReady(true);
      };
      provider.on('synced', onSynced);
      unsubs.push(() => provider.off('synced', onSynced));
    }

    // Push local user document mutations to Yjs.
    const unlistenStore = store.listen(
      ({ changes }) => {
        doc.transact(() => {
          for (const record of Object.values(changes.added)) {
            yRecords.set(record.id, record);
          }
          for (const [, to] of Object.values(changes.updated)) {
            yRecords.set(to.id, to);
          }
          for (const record of Object.values(changes.removed)) {
            yRecords.delete(record.id);
          }
        }, YJS_ORIGIN);
      },
      { source: 'user', scope: 'document' },
    );
    unsubs.push(unlistenStore);

    // Apply remote Yjs mutations to the tldraw store.
    const onYMapChange = (event: Y.YMapEvent<TLRecord>, txn: Y.Transaction) => {
      if (txn.origin === YJS_ORIGIN || isDisposed) return;
      const toPut: TLRecord[] = [];
      const toRemove: TLRecord['id'][] = [];

      event.changes.keys.forEach((change, key) => {
        if (change.action === 'add' || change.action === 'update') {
          const rec = yRecords.get(key);
          if (rec) toPut.push(rec);
        } else if (change.action === 'delete') {
          toRemove.push(key as TLRecord['id']);
        }
      });

      store.mergeRemoteChanges(() => {
        if (toPut.length > 0) store.put(toPut);
        if (toRemove.length > 0) store.remove(toRemove);
      });
    };
    yRecords.observe(onYMapChange);
    unsubs.push(() => yRecords.unobserve(onYMapChange));

    // Presence / live cursors via Hocuspocus awareness.
    const awareness = provider.awareness;
    if (awareness) {
      const presenceId = InstancePresenceRecordType.createId(String(doc.clientID));
      const presenceDerivation = createPresenceStateDerivation($user, presenceId)(store);

      const stopPresenceReact = react('sync tldraw presence to awareness', () => {
        const presence = presenceDerivation.get();
        awareness.setLocalStateField('presence', presence);
      });
      unsubs.push(stopPresenceReact);

      const syncRemotePresence = () => {
        if (isDisposed) return;
        const states = awareness.getStates();
        const remotePresences: TLInstancePresence[] = [];
        const activeIds = new Set<TLInstancePresence['id']>();

        states.forEach((state, clientId) => {
          if (clientId === awareness.clientID) return;
          const p = (state as { presence?: TLInstancePresence | null } | null)?.presence;
          if (p && p.typeName === 'instance_presence') {
            remotePresences.push(p);
            activeIds.add(p.id);
          }
        });

        const existingPresenceIds = store
          .allRecords()
          .filter(
            (r): r is TLInstancePresence =>
              r.typeName === 'instance_presence' && r.id !== presenceId,
          )
          .map((r) => r.id)
          .filter((id) => !activeIds.has(id));

        store.mergeRemoteChanges(() => {
          if (remotePresences.length > 0) store.put(remotePresences);
          if (existingPresenceIds.length > 0) store.remove(existingPresenceIds);
        });
      };

      awareness.on('change', syncRemotePresence);
      syncRemotePresence();
      unsubs.push(() => {
        awareness.off('change', syncRemotePresence);
        awareness.setLocalStateField('presence', null);
      });
    }

    return () => {
      isDisposed = true;
      for (const unsub of unsubs) unsub();
    };
  }, [store, doc, provider, $user]);

  return ready ? store : null;
}
