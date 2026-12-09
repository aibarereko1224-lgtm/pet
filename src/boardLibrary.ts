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

const DATABASE = 'itabag-studio-board-library';
const CARDS = 'cards';
const BOARDS = 'boards';

function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(CARDS, { keyPath: 'id' });
      request.result.createObjectStore(BOARDS, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function libraryTransaction<T>(
  stores: string[], mode: IDBTransactionMode, run: (transaction: IDBTransaction) => IDBRequest<T>,
): Promise<T> {
  const database = await openLibrary();
  try {
    const transaction = database.transaction(stores, mode);
    return await new Promise<T>((resolve, reject) => {
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
      try {
        const request = run(transaction);
        transaction.oncomplete = () => resolve(request.result);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  } finally {
    database.close();
  }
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
