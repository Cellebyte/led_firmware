declare module '@micropython/micropython-webassembly-pyscript/micropython.mjs' {
  export interface MicroPython {
    _module: { HEAPU8: Uint8Array };
    FS: {
      mkdir(path: string): void;
      readFile(path: string, options: { encoding: 'utf8' }): string;
      writeFile(path: string, data: string): void;
    };
    registerJsModule(name: string, module: object): void;
    pyimport(name: string): unknown;
    runPython(code: string): unknown;
  }

  export function loadMicroPython(options: {
    stdout?: (line: string) => void;
    stderr?: (line: string) => void;
    linebuffer?: boolean;
  }): Promise<MicroPython>;
}
