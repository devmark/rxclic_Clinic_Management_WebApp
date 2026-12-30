const test = require("node:test"),
  assert = require("node:assert/strict");
process.env.EMBEDDED = process.env.PG_TEST_SCHEMA ? "0" : "1";
test("separate clinics, private patient records and invoices", async (t) => {
  if (process.env.PG_TEST_SCHEMA) {
    const schema =
      "test_" + require("node:crypto").randomBytes(10).toString("hex");
    const client = new (require("pg").Client)();
    await client.connect();
    await client.query("CREATE SCHEMA " + schema);
    process.env.PGOPTIONS = "-c search_path=" + schema;
    t.after(async () => {
      await client.query("DROP SCHEMA " + schema + " CASCADE");
      await client.end();
    });
  }
  const db = await require("../src/db")();
  const server = require("../src/server")(db).listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  t.after(async () => {
    server.close();
    if (db.close) await db.close();
    else await db.end();
  });
  const client = (slug = "") => {
    let cookie = "";
    return async (path, data, status = 200) => {
      const res = await fetch(
        "http://127.0.0.1:" + server.address().port + "/api/" + path,
        {
          method: data ? "POST" : "GET",
          headers: {
            cookie,
            "content-type": "application/json",
            "X-Workspace": slug,
          },
          body: JSON.stringify(data),
        },
      );
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      const body = await res.text();
      assert.equal(res.status, status, path + ": " + body.slice(0, 120));
      return body.startsWith("%PDF") ? "pdf" : JSON.parse(body);
    };
  };
  const a = client(),
    b = client(),
    p = client("oak"),
    q = client("oak");
  const password = "example-test-only";
  for (const [call, slug] of [
    [a, "oak"],
    [b, "elm"],
  ]) {
    await call("auth", {
      email: slug + "@example.org",
      password,
      register: true,
    });
    await call("settings", {
      slug,
      name: slug,
      provider: "Clinic staff",
      phone: "123",
      address: "Local",
      currency: "INR",
    });
  }
  const { code } = await a("invite", { name: "Test patient" });
  const auth = { code, slug: "oak", email: "p@example.org", password };
  await q("auth", { ...auth, slug: "elm", register: true }, 401);
  await p("auth", { ...auth, register: true });
  await q("auth", { ...auth, register: true }, 401);
  await q("auth", {
    ...auth,
    email: "other@example.org",
    register: true,
    ...(await a("invite", { name: "Other patient" })),
  });
  await p("logout", {});
  await p("auth", { ...auth, code: "wrong" }, 401);
  await p("auth", auth);
  const { id } = await p("appointment", {
    slot: "2099-01-01T12:30",
    reason: "Visit",
  });
  await b("status", { id, status: "Approved" }, 404);
  await p("status", { id, status: "Approved" }, 403);
  await a("status", { id, status: "Approved" });
  const record = await a("publish", {
    kind: "record",
    patient: code,
    diagnosis: "Test",
    treatment: "Demo",
    prescription: "Sample",
  });
  const bill = await a("publish", {
    kind: "invoice",
    patient: code,
    lines: [{ label: "Visit", qty: 2, price: 500 }],
    discount: 100,
    tax: 1000,
  });
  await a("status", { id: bill.id, status: "Paid" });
  await p("read", {});
  const home = await p("home");
  assert.equal(home.items.find((x) => x.id === bill.id).body.total, 990);
  assert.equal(home.items.find((x) => x.id === bill.id).body.status, "Paid");
  assert.equal((await b("home")).items.length, 0);
  assert.equal((await q("home")).items.length, 0);
  for (const x of [record, bill]) {
    assert.equal(await p("pdf/" + x.id), "pdf");
    await b("pdf/" + x.id, undefined, 404);
    await q("pdf/" + x.id, undefined, 404);
  }
});
