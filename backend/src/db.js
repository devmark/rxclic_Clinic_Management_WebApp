const { Pool } = require("pg");
async function connect() {
  const db =
    process.env.EMBEDDED === "1"
      ? new (require("@electric-sql/pglite").PGlite)(
          process.env.DATA_DIR || "memory://",
        )
      : new Pool();

  const schema = require("fs").readFileSync(__dirname + "/schema.sql", "utf8");
  if (db.exec) await db.exec(schema);
  else await db.query(schema);
  return db;
}
module.exports = connect;
