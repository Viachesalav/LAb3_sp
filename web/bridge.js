"use strict";
// Wasm працює з буфером пам'яті. Файлові дескриптори WASI не відкриваємо.
function createParser(bytes) {
    const unavailable = () => 8; // WASI EBADF
    const imports = {
        fd_close: unavailable, fd_fdstat_get: unavailable, fd_read: unavailable,
        fd_seek: unavailable, fd_write: unavailable, random_get: () => 52,
        proc_exit(code) { throw Error("WASI exit " + code); }
    };
    const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes),
        {wasi_snapshot_preview1: imports}).exports;
    wasm._initialize();
    return source => {
        const input = new TextEncoder().encode(source);
        if (input.length <= 32768)
            new Uint8Array(wasm.memory.buffer, wasm.input_ptr(), input.length).set(input);
        const start = wasm.analyze(input.length);
        const mem = new Uint8Array(wasm.memory.buffer);
        const end = mem.indexOf(0, start);
        return JSON.parse(new TextDecoder().decode(mem.subarray(start, end)));
    };
}
if (typeof module !== "undefined") module.exports = createParser;
