export interface StoredFile {
  /** Where the driver keeps the file - an absolute disk path (local) or an object key (S3). Needed for `remove()`, never exposed to clients. */
  storedPath: string;
  /** The short, generated name used in the public URL - what `UploadsController.serve()` looks up. */
  storedName: string;
  url: string;
}

export interface FileToStore {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');

/**
 * The same interface/implementation split the frontend uses for its own
 * services (interface + swappable implementation). `LocalDiskStorage` is the
 * default; `S3Storage` is the documented second option, selected by
 * `UPLOAD_DRIVER=s3`.
 */
export interface StorageService {
  save(file: FileToStore): Promise<StoredFile>;
  remove(storedPath: string): Promise<void>;
}
