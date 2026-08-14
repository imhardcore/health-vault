/**
 * 字节视图类型桥接（仅 Web adapter 实现层内部使用，不对 domain 暴露）。
 *
 * 背景：TypeScript 5.7 起 `Uint8Array` 带上了 `ArrayBufferLike` 泛型参数，而 DOM lib 中
 * `BufferSource` 已收窄为 `ArrayBufferView<ArrayBuffer> | ArrayBuffer`（显式排除
 * SharedArrayBuffer）。于是把 `Uint8Array<ArrayBufferLike>` 传给 `crypto.subtle.*`
 * 或 OPFS `writable.write()` 会报 TS2345 / TS2322 / TS2769。
 *
 * 运行时二者完全等价：本项目的字节一律来自 `crypto.getRandomValues`、`TextEncoder.encode`、
 * `new Uint8Array(...)` 与 IndexedDB 结构化克隆，其 `buffer` 必为 `ArrayBuffer`，
 * 全程不使用 `SharedArrayBuffer`（无 COOP/COEP 跨源隔离，浏览器也不会提供）。
 *
 * 因此这里只做**类型层**收窄，并集中于本文件：
 * - 不降级 TypeScript 版本，不放宽 tsconfig 的 strict 选项；
 * - 调用点不出现散落的 `as any`；
 * - 将来 lib.dom 修正后，只需删除本文件与其 14 处调用。
 */

/**
 * 把 `Uint8Array` 作为 DOM `BufferSource` 传入（Web Crypto / OPFS 入参）。
 * 命名取 "buffer source" 缩写，保证密码学调用行不被类型转换撑长而降低可读性。
 */
export function bs(bytes: Uint8Array): BufferSource {
  return bytes as unknown as BufferSource;
}
