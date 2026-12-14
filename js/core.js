// Bridge to the Rust core shared with Android. Sources in core/, build with core/build.sh.
const url = new URL('../wasm/registro_core.wasm', import.meta.url);
// Node's fetch cannot read file: URLs, and the tests import these modules.
const bytes = url.protocol === 'file:'
  ? await (await import('node:fs/promises')).readFile(url)
  : await (await fetch(url)).arrayBuffer();
const {instance:{exports}} = await WebAssembly.instantiate(bytes);
const encoder = new TextEncoder(), decoder = new TextDecoder();

export function core(op, args) {
  const request = encoder.encode(JSON.stringify({op, ...args}));
  const input = exports.alloc(request.length);
  new Uint8Array(exports.memory.buffer).set(request, input);
  const packed = exports.call(input, request.length);
  const output = Number(packed >> 32n), length = Number(packed & 0xffffffffn);
  const response = JSON.parse(decoder.decode(new Uint8Array(exports.memory.buffer, output, length)));
  exports.free(output, length);
  if (response.error) throw new Error(response.error);
  return response.value;
}
