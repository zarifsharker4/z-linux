export type ByteListener = (bytes: Uint8Array) => void;

const listeners = new Set<ByteListener>();

/** Serial output of the guest, shared by the terminal views. */
export const termBus = {
  add(l: ByteListener) {
    listeners.add(l);
  },
  remove(l: ByteListener) {
    listeners.delete(l);
  },
  emit(b: Uint8Array) {
    listeners.forEach((f) => f(b));
  },
};
