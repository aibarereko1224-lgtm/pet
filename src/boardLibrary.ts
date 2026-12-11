import { makeId } from './model';
import type { Art, BoardState, Spec } from './model';

export interface BoardCard {
  id: string;
  name: string;
  width: number;
  height: number;
  pieceCount: number;
  savedAt: number;
  thumbnail: Blob;
}

export interface BoardSnapshot {
  board: BoardState;
  art: Art[];
  zoom: number;
  activeArt: string;
  spec: Spec;
}

interface SavedArt extends Omit<Art, 'url'> {
  image: Blob;
}

export interface SavedBoard extends Omit<BoardSnapshot, 'board' | 'art'> {
  id: string;
  board: Omit<BoardState, 'background'>;
  background: Blob | null;
  art: SavedArt[];
}

export type GalleryAsset = Art | SavedArt;

export interface WorkspaceDraft extends Omit<BoardSnapshot, 'board' | 'art'> {
  board: Omit<BoardState, 'background'>;
  background: Blob | string | null;
  artOrder: string[];
}

export interface LocalWorkspace {
  art: GalleryAsset[];
  draft?: WorkspaceDraft;
}

const DATABASE = 'itabag-studio-board-library';
const CARDS = 'cards';
const BOARDS = 'boards';
const GALLERY = 'gallery';
const DRAFTS = 'drafts';
const CURRENT_DRAFT = 'current';

let connection: IDBDatabase | undefined;
let opening: Promise<IDBDatabase> | undefined;

function openLibrary(): Promise<IDBDatabase> {
  if (connection) return Promise.resolve(connection);
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    let blocked = false;
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) {
        request.result.createObjectStore(CARDS, { keyPath: 'id' });
        request.result.createObjectStore(BOARDS, { keyPath: 'id' });
      }
      if (oldVersion < 2) {
        request.result.createObjectStore(GALLERY, { keyPath: 'id' });
        request.result.createObjectStore(DRAFTS);
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      connection = database;
      const disconnect = () => { if (connection === database) connection = undefined; };
      database.onclose = disconnect;
      database.onversionchange = () => {
        database.close();
        disconnect();
      };
      resolve(database);
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('IndexedDB upgrade blocked'));
    };
    request.onerror = () => reject(request.error);
  }).finally(() => { opening = undefined; });
  return opening;
}

async function libraryTransaction<T>(
  stores: string[], mode: IDBTransactionMode, run: (transaction: IDBTransaction) => IDBRequest<T> | (() => T),
): Promise<T> {
  const database = connection ?? await openLibrary();
  const transaction = database.transaction(stores, mode);
  return new Promise<T>((resolve, reject) => {
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    try {
      const result = run(transaction);
      transaction.oncomplete = () => resolve(typeof result === 'function' ? result() : result.result);
      // Start committing even if the page is about to be hidden or unloaded.
      if (mode === 'readwrite') transaction.commit?.();
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export function readLocalWorkspace(): Promise<LocalWorkspace> {
  return libraryTransaction([GALLERY, DRAFTS], 'readonly', (transaction) => {
    const art = transaction.objectStore(GALLERY).getAll();
    const draft = transaction.objectStore(DRAFTS).get(CURRENT_DRAFT);
    return () => ({ art: art.result, draft: draft.result });
  });
}

export function saveLocalWorkspace(draft: WorkspaceDraft, assets: GalleryAsset[]) {
  return libraryTransaction([GALLERY, DRAFTS], 'readwrite', (transaction) => {
    const gallery = transaction.objectStore(GALLERY);
    for (const asset of assets) gallery.put(asset);
    return transaction.objectStore(DRAFTS).put(draft, CURRENT_DRAFT);
  });
}

export async function saveLocalBoard(
  snapshot: BoardSnapshot, name: string, thumbnail: Blob, readImage: (url: string) => Promise<Blob>,
) {
  const { board: currentBoard, art, zoom, activeArt, spec } = snapshot;
  const { background: backgroundUrl, ...board } = currentBoard;
  const [background, images] = await Promise.all([
    backgroundUrl ? readImage(backgroundUrl) : null,
    Promise.all(art.map(async ({ url, ...asset }) => ({ ...asset, image: await readImage(url) }))),
  ]);
  const id = makeId();
  const card: BoardCard = {
    id, name, width: board.width, height: board.height, pieceCount: board.pieces.length, savedAt: Date.now(), thumbnail,
  };
  const saved: SavedBoard = { id, board, background, art: images, zoom, activeArt, spec };

  await libraryTransaction([CARDS, BOARDS], 'readwrite', (transaction) => {
    transaction.objectStore(CARDS).add(card);
    return transaction.objectStore(BOARDS).add(saved);
  });
}

export async function listBoardCards(): Promise<BoardCard[]> {
  const cards = await libraryTransaction<BoardCard[]>([CARDS], 'readonly', (transaction) =>
    transaction.objectStore(CARDS).getAll());
  return cards.sort((first, second) => second.savedAt - first.savedAt);
}

export function readSavedBoard(id: string): Promise<SavedBoard | undefined> {
  return libraryTransaction([BOARDS], 'readonly', (transaction) => transaction.objectStore(BOARDS).get(id));
}

export async function deleteSavedBoard(id: string) {
  await libraryTransaction([CARDS, BOARDS], 'readwrite', (transaction) => {
    transaction.objectStore(CARDS).delete(id);
    return transaction.objectStore(BOARDS).delete(id);
  });
}
