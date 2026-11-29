// Ships ONNX Runtime's CPU-only build with the extension (see src/utils/onnxRuntime.ts).
import { cpSync } from "node:fs";

for (const extension of ["mjs", "wasm"]) {
    const file = `ort-wasm-simd-threaded.${extension}`;
    cpSync(`node_modules/onnxruntime-web/dist/${file}`, `dist/ort/${file}`);
}
