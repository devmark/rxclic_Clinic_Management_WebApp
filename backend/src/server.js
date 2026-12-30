const express = require("express"),
  crypto = require("node:crypto"),
  path = require("node:path");
const { rateLimit } = require("express-rate-limit");
const derive = require("node:util").promisify(crypto.scrypt);
const random = () => crypto.randomBytes(16).toString("hex");
const digest = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");
function check(ok, message = "Invalid details", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function str(v, max = 100, optional = false) {
  check(
    typeof v === "string" && (optional || v.trim()) && v.length <= max,
    "Check required fields and text length",
  );
  return v.trim();
}
async function password(value, salt = random()) {
  check(
    typeof value === "string" && value.length >= 10 && value.length <= 128,
    "Use 10–128 characters for the password",
  );
  return salt + ":" + (await derive(value, salt, 64)).toString("hex");
}
function create(db) {
  const app = express(),
    query = async (sql, ...params) => (await db.query(sql, params)).rows;
  const one = async (...args) => (await query(...args))[0];
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'",
      "Cache-Control": "no-store",
    });
    if (req.method === "POST" && !req.is("application/json"))
      return res.sendStatus(415);
    next();
  });
  app.use(express.json({ limit: "3mb" }));
  app.get("/api/health", async (req, res) =>
    res.json(await one("SELECT 1 as ok")),
  );
  app.get("/api/clinic/:slug", async (req, res) => {
    const c = await one(
      "SELECT profile FROM clinics WHERE slug=$1",
      req.params.slug,
    );
    check(c, "Clinic not found", 404);
    res.json(c.profile);
  });
  app.post(
    "/api/auth",
    rateLimit({ windowMs: 600000, limit: 60 }),
    async (req, res) => {
      const b = req.body,
        email = str(b.email, 200).toLowerCase();
      check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email");
      let account,
        code = null;
      if (b.slug) {
        code = str(b.code).toUpperCase();
        if (b.register)
          account = await one(
            "UPDATE patients SET email=$1, secret=$2 WHERE clinic=(SELECT id FROM clinics WHERE slug=$3) AND code=$4 AND email IS NULL RETURNING clinic",
            email,
            await password(b.password),
            b.slug,
            code,
          );
        else
          account = await one(
            "SELECT clinic,secret FROM patients WHERE clinic=(SELECT id FROM clinics WHERE slug=$1) AND email=$2 AND code=$3",
            b.slug,
            email,
            code,
          );
      } else if (b.register)
        account = await one(
          "INSERT INTO clinics(email,secret) VALUES($1,$2) RETURNING id AS clinic",
          email,
          await password(b.password),
        );
      else
        account = await one(
          "SELECT id AS clinic,secret FROM clinics WHERE email=$1",
          email,
        );
      check(
        account &&
          (b.register ||
            crypto.timingSafeEqual(
              Buffer.from(account.secret),
              Buffer.from(
                await password(b.password, account.secret.split(":")[0]),
              ),
            )),
        "Check your credentials or registration number",
        401,
      );
      const token = random() + random();
      await query("DELETE FROM sessions WHERE expires<=now()");
      await query(
        "INSERT INTO sessions(token,clinic,patient) VALUES($1,$2,$3)",
        digest(token),
        account.clinic,
        code,
      );
      res
        .cookie("session", token, {
          httpOnly: true,
          sameSite: "strict",
          secure: process.env.SECURE_COOKIE === "1",
          maxAge: 28800000,
        })
        .json({ ok: true });
    },
  );
  app.use("/api", async (req, res, next) => {
    const token = digest(
      req.headers.cookie?.match(/(?:^|; *)session=([a-f0-9]+)/)?.[1] || "",
    );
    const session = await one(
      "SELECT clinic,patient,slug,profile FROM sessions JOIN clinics ON clinics.id=clinic WHERE token=$1 AND expires>now()",
      token,
    );
    check(session, "Sign in again", 401);
    check(
      (req.get("X-Workspace") || "") === (session.patient ? session.slug : ""),
      "Open your own workspace",
      401,
    );
    req.user = { ...session, token };
    next();
  });
  app.post("/api/logout", async (req, res) => {
    await query("DELETE FROM sessions WHERE token=$1", req.user.token);
    res.clearCookie("session").json({});
  });
  function admin(req, res, next) {
    check(!req.user.patient, "Administrator access required", 403);
    next();
  }
  app.post("/api/settings", admin, async (req, res) => {
    const b = req.body,
      slug = req.user.slug || str(b.slug, 48).toLowerCase();
    check(
      /^[a-z0-9][a-z0-9-]{1,47}$/.test(slug) && slug !== "api",
      "Choose a URL of 2–48 letters, digits or hyphens",
    );
    const profile = {
      name: str(b.name),
      provider: str(b.provider),
      license: str(b.license || "", 60, true),
      address: str(b.address, 300),
      phone: str(b.phone),
      currency: str(b.currency, 3),
      logo: b.logo || "",
      specialty: str(b.specialty || "", 100, true),
    };
    check(
      ["INR", "USD", "GBP", "EUR", "BDT", "AUD", "CAD", "AED"].includes(
        profile.currency,
      ),
      "Unsupported currency",
    );
    check(
      !profile.logo ||
        (/^data:image\/(png|jpeg);base64,[\w+/=]+$/.test(profile.logo) &&
          profile.logo.length < 700000),
      "Use a small PNG or JPEG",
    );
    await query(
      "UPDATE clinics SET slug=$1,profile=$2 WHERE id=$3",
      slug,
      JSON.stringify(profile),
      req.user.clinic,
    );
    res.json({});
  });
  app.get("/api/home", async (req, res) => {
    const { clinic, patient, profile, slug } = req.user;
    const people = await query(
      "SELECT code,name,email FROM patients WHERE clinic=$1 AND ($2::text IS NULL OR code=$2) ORDER BY name",
      clinic,
      patient,
    );
    const items = await query(
      "SELECT id,patient,kind,body,created FROM entries WHERE clinic=$1 AND ($2::text IS NULL AND (kind!='notice' OR patient IS NULL) OR patient=$2 OR kind='article') ORDER BY id DESC",
      clinic,
      patient,
    );
    res.json({ patient, profile, slug, people, items });
  });
  app.post("/api/invite", admin, async (req, res) => {
    const code = "PT-" + crypto.randomBytes(8).toString("hex").toUpperCase();
    await query(
      "INSERT INTO patients(clinic,code,name) VALUES($1,$2,$3)",
      req.user.clinic,
      code,
      str(req.body.name),
    );
    res.json({ code });
  });
  const add = (clinic, patient, kind, data) =>
    one(
      "INSERT INTO entries(clinic,patient,kind,body) VALUES($1,$2,$3,$4) RETURNING id",
      clinic,
      patient,
      kind,
      JSON.stringify(data),
    );
  const notice = (clinic, patient, message) =>
    add(clinic, patient, "notice", { message, read: false });
  app.post("/api/read", async (req, res) => {
    await query(
      `UPDATE entries SET body=body||'{"read":true}'::jsonb WHERE kind='notice' AND clinic=$1 AND patient IS NOT DISTINCT FROM $2`,
      req.user.clinic,
      req.user.patient,
    );
    res.json({});
  });
  app.post("/api/appointment", async (req, res) => {
    const { clinic, patient } = req.user,
      slot = str(req.body.slot);
    check(patient, "Patient access required", 403);
    check(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(slot) &&
        Number.isFinite(Date.parse(slot)),
      "Invalid appointment date",
    );
    check(
      !(await one(
        "SELECT id FROM entries WHERE clinic=$1 AND kind='appointment' AND body->>'slot'=$2 AND body->>'status'='Approved'",
        clinic,
        slot,
      )),
      "Slot already booked",
      409,
    );
    const result = await add(clinic, patient, "appointment", {
      slot,
      reason: str(req.body.reason, 500),
      status: "Pending",
    });
    await notice(
      clinic,
      null,
      "Appointment requested for " + slot.replace("T", " "),
    );
    res.json(result);
  });
  app.post("/api/status", admin, async (req, res) => {
    const { id, status } = req.body,
      { clinic } = req.user;
    check(["Approved", "Rejected", "Paid"].includes(status));
    const paid = status === "Paid";
    const item = await one(
      "UPDATE entries SET body=jsonb_set(body,'{status}',to_jsonb($1::text)) WHERE id=$2 AND clinic=$3 AND kind=$4 AND body->>'status'=$5 RETURNING patient,body",
      status,
      id,
      clinic,
      paid ? "invoice" : "appointment",
      paid ? "Due" : "Pending",
    );
    check(item, "Item unavailable", 404);
    await notice(
      clinic,
      item.patient,
      paid
        ? "Payment recorded for bill #" + id
        : "Appointment " + item.body.slot.replace("T", " ") + " • " + status,
    );
    res.json({});
  });
  app.post("/api/publish", admin, async (req, res) => {
    const { clinic, profile } = req.user,
      b = req.body,
      kind = b.kind;
    let data,
      patient = b.patient;
    if (kind === "article") {
      patient = null;
      data = { title: str(b.title), content: str(b.content, 5000) };
    } else {
      check(
        await one(
          "SELECT code FROM patients WHERE clinic=$1 AND code=$2",
          clinic,
          patient,
        ),
        "Choose a patient",
      );
      if (kind === "record") {
        const attachment = b.attachment || "";
        check(
          !attachment ||
            (/^data:(image\/(png|jpeg)|application\/pdf);base64,[\w+/=]+$/.test(
              attachment,
            ) &&
              attachment.length < 2100000),
          "Invalid attachment",
        );
        data = {
          age: str(b.age || "", 24, true),
          review: str(b.review || "", 50, true),
          diagnosis: str(b.diagnosis, 500),
          treatment: str(b.treatment, 1000),
          prescription: str(b.prescription, 3000),
          notes: str(b.notes || "", 1000, true),
          attachment,
        };
      } else {
        check(
          kind === "invoice" &&
            Array.isArray(b.lines) &&
            b.lines.length &&
            b.lines.length <= 20,
        );
        const lines = b.lines.map((l) => {
          check(
            Number.isInteger(l.qty) &&
              l.qty > 0 &&
              l.qty <= 1000 &&
              Number.isInteger(l.price) &&
              l.price >= 0 &&
              l.price <= 100000000,
          );
          return { label: str(l.label), qty: l.qty, price: l.price };
        });
        const subtotal = lines.reduce((v, l) => v + l.qty * l.price, 0);
        check(
          Number.isInteger(b.discount) &&
            b.discount >= 0 &&
            b.discount <= subtotal &&
            Number.isInteger(b.tax) &&
            b.tax >= 0 &&
            b.tax <= 10000,
          "Invalid discount or tax",
        );
        const tax = Math.round(((subtotal - b.discount) * b.tax) / 10000);
        data = {
          lines,
          subtotal,
          discount: b.discount,
          tax,
          total: subtotal - b.discount + tax,
          currency: profile.currency,
          status: "Due",
        };
      }
    }
    const result = await add(clinic, patient, kind, data);
    if (patient)
      await notice(clinic, patient, "New " + kind + " #" + result.id);
    else
      await query(
        "INSERT INTO entries(clinic,patient,kind,body) SELECT clinic,code,'notice',$1 FROM patients WHERE clinic=$2",
        JSON.stringify({ message: "New article: " + data.title, read: false }),
        clinic,
      );
    res.json(result);
  });
  app.get("/api/pdf/:id", async (req, res) => {
    const { clinic, patient, profile } = req.user;
    const row = await one(
      "SELECT e.*,p.name FROM entries e JOIN patients p ON e.clinic=p.clinic AND e.patient=p.code WHERE e.clinic=$1 AND e.id=$2 AND ($3::text IS NULL OR e.patient=$3) AND e.kind IN ('record','invoice')",
      clinic,
      req.params.id,
      patient,
    );
    check(row, "Document unavailable", 404);
    require("./pdf")(res, row, profile);
  });
  const dir = path.resolve(__dirname, "../../frontend");
  for (const family of ["manrope", "newsreader"])
    app.use(
      "/fonts/" + family,
      express.static(
        path.join(
          __dirname,
          "../node_modules/@fontsource-variable",
          family,
          "files",
        ),
      ),
    );
  app.use(express.static(dir));
  app.get("/:slug", (req, res) => res.sendFile(path.join(dir, "index.html")));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.code === "23505")
      return res.status(409).json({
        error: "Email, clinic URL or appointment slot already in use",
      });
    if (!err.status) console.error(err.code || err.name);
    res
      .status(err.status || 500)
      .json({ error: err.status ? err.message : "Unable to complete request" });
  });
  return app;
}
module.exports = create;
if (require.main === module)
  require("./db")()
    .then((db) =>
      create(db).listen(
        process.env.PORT || 5000,
        process.env.HOST || "0.0.0.0",
        () => console.log("rxclic ready"),
      ),
    )
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
