// The storage code's view of node:sqlite: the real database and statements, with each row typed as
// a plain record (every query knows its own columns; node:sqlite can't). get() has no row when
// nothing matches; count(*), sum(…) and PRAGMA queries always have one, so their reads say get()!.
type SqlRow = Record<string, any>;
type SqlStatement = Omit<import('node:sqlite').StatementSync, 'get' | 'all' | 'iterate'> & {
  get(...params: any[]): SqlRow | undefined;
  all(...params: any[]): SqlRow[];
  iterate(...params: any[]): IterableIterator<SqlRow>;
};
type DB = Omit<import('node:sqlite').DatabaseSync, 'prepare'> & { prepare(sql: string): SqlStatement };
