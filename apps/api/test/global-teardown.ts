export default async function globalTeardown() {
  await globalThis.__MEDCORE_PG__?.stop();
}
