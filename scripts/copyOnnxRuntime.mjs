// Ships ONNX Runtime's GPU and CPU builds with the extension (see src/utils/onnxRuntime.ts).
import { cpSync } from "node:fs";

const RUNTIMES = ["ort-wasm-simd-threaded.asyncify", "ort-wasm-simd-threaded"];

for (const runtime of RUNTIMES) {
    for (const extension of ["mjs", "wasm"]) {
        const file = `${runtime}.${extension}`;
        cpSync(`node_modules/onnxruntime-web/dist/${file}`, `dist/ort/${file}`);
    }
}
