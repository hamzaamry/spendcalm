// One shared SQLite connection: transactions must never overlap ("cannot start a transaction within a transaction").
// Every transaction goes through this queue. Never call serial() from inside serial() — it would wait on itself.
let chain: Promise<unknown> = Promise.resolve();
export function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}
