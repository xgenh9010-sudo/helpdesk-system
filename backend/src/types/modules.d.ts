declare module 'jsonwebtoken' {
  export function sign(
    payload: string | object | Buffer,
    secretOrPrivateKey: string | Buffer,
    options?: { expiresIn?: string | number },
  ): string;
  export function verify(token: string, secretOrPublicKey: string | Buffer): unknown;
}

declare module 'multer' {
  class MulterError extends Error {
    code: string;
    field?: string;
  }

  interface DiskStorageOptions {
    destination: string;
    filename: (
      req: import('express').Request,
      file: Express.Multer.File,
      cb: (error: Error | null, filename: string) => void,
    ) => void;
  }

  interface Options {
    storage?: unknown;
    limits?: { fileSize?: number; files?: number };
    fileFilter?: (
      req: import('express').Request,
      file: Express.Multer.File,
      cb: (error: Error | null, acceptFile?: boolean) => void,
    ) => void;
  }

  function multer(options?: Options): {
    array(fieldName: string, maxCount?: number): import('express').RequestHandler;
    single(fieldName: string): import('express').RequestHandler;
  };
  namespace multer {
    export { MulterError };
    export function diskStorage(options: DiskStorageOptions): unknown;
  }
  export = multer;
}
