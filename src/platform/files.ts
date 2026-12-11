/**
 * Files on this phone only (Screen 8): save to a folder the user picks (Android Storage Access
 * Framework, e.g. Downloads/ThuttuFlow), share through the Android share sheet, pick a backup
 * file. Nothing is uploaded: the app the user picks in the share sheet receives the file.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export type FileData = string | Uint8Array;

/** Every file this app writes in its cache starts with this, so Erase can find them. */
const CACHE_PREFIX = 'ThuttuFlow';

/** Writes a file into the app cache (for sharing). Returns it. */
export function writeTemp(name: string, data: FileData): File {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(data);
  return f;
}

/** Deletes cached exports and backups (Erase all data, after sharing). */
export async function clearExportCache(): Promise<void> {
  try {
    for (const item of new Directory(Paths.cache).list()) {
      if (item instanceof File && item.name.startsWith(CACHE_PREFIX)) item.delete();
    }
  } catch {
    // Nothing cached, or the cache is gone already.
  }
}

/** Opens the Android share sheet for a cached file. */
export async function shareFile(file: File, mimeType: string, title: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing unavailable');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title });
}

/**
 * Saves into the folder the user picked before (`dirUri`), or asks for one. Returns the folder
 * URI to remember, or null when the user cancelled.
 */
export async function saveToFolder(
  dirUri: string,
  name: string,
  mimeType: string,
  data: FileData,
): Promise<string | null> {
  const write = (dir: Directory) => {
    const f = dir.createFile(name, mimeType);
    f.write(data);
  };
  if (dirUri) {
    try {
      write(new Directory(dirUri));
      return dirUri;
    } catch {
      // Permission gone or folder deleted: ask again below.
    }
  }
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  write(dir);
  return dir.uri;
}

/** PDF from an HTML template, on the phone (expo-print). Returns the PDF bytes. */
export async function htmlToPdf(html: string): Promise<Uint8Array> {
  const { uri } = await Print.printToFileAsync({ html });
  const f = new File(uri);
  const bytes = await f.bytes();
  f.delete();
  return bytes;
}

/** Lets the user pick a backup file. null when cancelled. */
export async function pickFile(): Promise<{
  name: string;
  size: number;
  bytes: Uint8Array;
} | null> {
  const r = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (r.canceled || !r.result) return null;
  const f = r.result;
  return { name: f.name, size: f.size ?? 0, bytes: await f.bytes() };
}

/** Size of the database file in bytes (Profile footer), or null if it can't be read. */
export function fileSize(path: string | null | undefined): number | null {
  if (!path) return null;
  try {
    const f = new File(path.startsWith('file:') ? path : `file://${path}`);
    return f.exists ? (f.size ?? null) : null;
  } catch {
    return null;
  }
}
