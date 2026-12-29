import type { SupabaseClient } from "@supabase/supabase-js";

export const TEST_USER_ID = "11111111-1111-4111-8111-111111111111";
export const TEST_SAVE_ID = "22222222-2222-4222-8222-222222222222";

type Row = Record<string, unknown>;

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
}

class FakeQuery {
  private filters: Array<(row: Row) => boolean> = [];
  private orderBy: { column: string; ascending: boolean } | null = null;
  private limitCount: number | null = null;
  private mutation: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private selected = "*";
  private wantSingle = false;
  private wantMaybeSingle = false;

  constructor(
    private readonly table: string,
    private readonly db: FakeDatabase,
  ) {}

  select(columns = "*"): this {
    this.selected = columns;
    return this;
  }

  insert(payload: Row | Row[]): this {
    this.mutation = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.mutation = "update";
    this.payload = payload;
    return this;
  }

  delete(): this {
    this.mutation = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.orderBy = { column, ascending: options?.ascending ?? true };
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  maybeSingle(): Promise<QueryResult> {
    this.wantMaybeSingle = true;
    return this.execute();
  }

  single(): Promise<QueryResult> {
    this.wantSingle = true;
    return this.execute();
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private execute(): Promise<QueryResult> {
    if (this.db.failTables.has(this.table)) {
      return Promise.resolve({ data: null, error: { message: "forced failure" } });
    }

    const rows = this.db.tables[this.table] ?? [];

    if (this.mutation === "insert") {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const inserted = incoming.map((row) => ({
        id: typeof row.id === "string" ? row.id : crypto.randomUUID(),
        ...row,
      }));
      this.db.tables[this.table] = [...rows, ...inserted];
      const data = this.wantSingle || this.wantMaybeSingle ? inserted[0] : inserted;
      return Promise.resolve({ data, error: null });
    }

    const matched = rows.filter((row) => this.filters.every((filter) => filter(row)));

    if (this.mutation === "update") {
      const updated = matched.map((row) => Object.assign(row, this.payload ?? {}));
      const data = this.wantSingle || this.wantMaybeSingle ? updated[0] ?? null : updated;
      return Promise.resolve({ data, error: null });
    }

    if (this.mutation === "delete") {
      this.db.tables[this.table] = rows.filter((row) => !matched.includes(row));
      return Promise.resolve({ data: null, error: null });
    }

    let result = [...matched];
    if (this.orderBy) {
      const { column, ascending } = this.orderBy;
      result.sort((a, b) => {
        const left = String(a[column] ?? "");
        const right = String(b[column] ?? "");
        return ascending ? left.localeCompare(right) : right.localeCompare(left);
      });
    }
    if (this.limitCount !== null) {
      result = result.slice(0, this.limitCount);
    }
    if (this.selected !== "*") {
      const columns = this.selected.split(",").map((column) => column.trim());
      result = result.map((row) => {
        const projected: Row = {};
        for (const column of columns) {
          projected[column] = row[column];
        }
        return projected;
      });
    }

    if (this.wantSingle) {
      if (result.length !== 1) {
        return Promise.resolve({ data: null, error: { message: "expected one row" } });
      }
      return Promise.resolve({ data: result[0], error: null });
    }
    if (this.wantMaybeSingle) {
      return Promise.resolve({ data: result[0] ?? null, error: null });
    }
    return Promise.resolve({ data: result, error: null });
  }
}

export class FakeDatabase {
  tables: Record<string, Row[]> = {
    profiles: [],
    saved_games: [],
    generated_players: [],
    generated_scouts: [],
    generated_matches: [],
  };
  failTables = new Set<string>();
  user: { id: string } | null = { id: TEST_USER_ID };
  authError: { message: string } | null = null;
  signUpError: { message: string } | null = null;
  signInError: { message: string } | null = null;
  resetError: { message: string } | null = null;
  lastResetEmail: string | null = null;

  from(table: string): FakeQuery {
    if (!this.tables[table]) {
      this.tables[table] = [];
    }
    return new FakeQuery(table, this);
  }

  asClient(): SupabaseClient {
    return {
      auth: {
        getUser: () =>
          Promise.resolve({
            data: { user: this.user },
            error: this.authError,
          }),
        signUp: ({ email }: { email: string }) =>
          Promise.resolve({
            data: { user: this.signUpError ? null : { id: TEST_USER_ID, email } },
            error: this.signUpError,
          }),
        signInWithPassword: ({ email }: { email: string }) =>
          Promise.resolve({
            data: this.signInError ? { user: null, session: null } : {
              user: { id: TEST_USER_ID, email },
              session: { access_token: ["fixture", "session"].join("-") },
            },
            error: this.signInError,
          }),
        signOut: () => Promise.resolve({ error: null }),
        resetPasswordForEmail: (email: string) => {
          this.lastResetEmail = email;
          return Promise.resolve({ error: this.resetError });
        },
      },
      from: (table: string) => this.from(table),
    } as unknown as SupabaseClient;
  }
}

export function jsonRequest(
  url: string,
  init: RequestInit & { bodyJson?: unknown } = {},
): Request {
  const headers = new Headers(init.headers);
  if (init.bodyJson !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  return new Request(url, {
    ...init,
    headers,
    body: init.bodyJson !== undefined ? JSON.stringify(init.bodyJson) : init.body,
  });
}
