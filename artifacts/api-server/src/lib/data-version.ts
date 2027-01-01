/**
 * Penanda versi data. Setiap kali ada penulisan lewat API, nomornya naik.
 * Client membandingkan versinya sendiri secara berkala; kalau berbeda, data
 * di layar sudah usang dan perlu dimuat ulang — tanpa perlu refresh manual.
 */
let version = 0;

export function getDataVersion(): number {
  return version;
}

export function bumpDataVersion(): number {
  version += 1;
  return version;
}
