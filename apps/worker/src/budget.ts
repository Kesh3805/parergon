/** How many answers have been asked for today, in all and by each visitor. One of these counts for the whole site. */
import { DurableObject } from "cloudflare:workers";

export const PER_DAY = 400;
export const PER_VISITOR = 30;

export class Budget extends DurableObject {
  /** Counts one more question, or says which limit is reached. An address is kept only as a hash, and only for the day. */
  async take(address: string): Promise<"ok" | "visitor" | "site"> {
    const sql = this.ctx.storage.sql;
    const day = new Date().toISOString().slice(0, 10);
    sql.exec("CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL); CREATE TABLE IF NOT EXISTS used (who TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)");
    sql.exec("DELETE FROM salts WHERE day <> ?", day);
    sql.exec("DELETE FROM used WHERE day <> ?", day);
    sql.exec("INSERT OR IGNORE INTO salts VALUES (?, ?)", day, crypto.randomUUID());
    const { salt } = sql.exec<{ salt: string }>("SELECT salt FROM salts").one();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + address));
    const who = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const { total } = sql.exec<{ total: number }>("SELECT COALESCE(SUM(n), 0) AS total FROM used").one();
    const mine = sql.exec<{ n: number }>("SELECT n FROM used WHERE who = ?", who).toArray()[0]?.n ?? 0;
    if (total >= PER_DAY) return "site";
    if (mine >= PER_VISITOR) return "visitor";
    sql.exec("INSERT INTO used VALUES (?, ?, 1) ON CONFLICT (who) DO UPDATE SET n = n + 1", who, day);
    return "ok";
  }
}
