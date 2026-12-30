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

  const supportSessions = new Map();
  app.post(
    "/api/support",
    rateLimit({ windowMs: 600000, limit: 40 }),
    async (req, res) => {
      const { email, key, id, status, reply, logout } = req.body;
      let token = digest(
        req.headers.cookie?.match(/(?:^|; *)desk=([a-f0-9]+)/)?.[1] || "",
      );
      if (logout) {
        supportSessions.delete(token);
        return res.clearCookie("desk").json({});
      }
      if (key) {
        check(
          process.env.SUPPORT_PASSWORD &&
            email === process.env.SUPPORT_EMAIL &&
            crypto.timingSafeEqual(
              Buffer.from(digest(key)),
              Buffer.from(digest(process.env.SUPPORT_PASSWORD)),
            ),
          "Invalid administrator login",
          403,
        );
        const raw = random() + random();
        token = digest(raw);
        supportSessions.set(token, Date.now() + 3600000);
        res.cookie("desk", raw, {
          httpOnly: true,
          sameSite: "strict",
          secure: process.env.SECURE_COOKIE === "1",
        });
      }
      check(
        supportSessions.get(token) > Date.now(),
        "Administrator login required",
        403,
      );
      if (id) {
        check(["Open", "In progress", "Resolved"].includes(status));
        await query(
          "UPDATE tickets SET status=$1,reply=$2 WHERE id=$3",
          status,
          str(reply, 2000, true),
          id,
        );
      }
      res.json(
        await query(
          "SELECT t.id,slug,category,description,status,reply,created,patient IS NULL AS owner FROM tickets t JOIN clinics c ON c.id=t.clinic ORDER BY t.id DESC",
        ),
      );
    },
  );

  app.use("/api", async (req, res, next) => {
    const scope = req.get("X-Manage-Clinic");
    if (scope) {
      const token = digest(
        req.headers.cookie?.match(/(?:^|; *)desk=([a-f0-9]+)/)?.[1] || "",
      );
      check(
        supportSessions.get(token) > Date.now(),
        "Platform login required",
        403,
      );
      if (req.path === "/directory" && req.method === "GET") {
        return res.json(
          await query(
            "SELECT c.id,c.slug,c.email,c.profile->>'name' AS name,(SELECT count(*) FROM patients p WHERE p.clinic=c.id) AS patients FROM clinics c WHERE slug IS NOT NULL ORDER BY name",
          ),
        );
      }
      check(
        (/^\d+$/.test(scope) &&
          [
            "/home",
            "/doctor",
            "/settings",
            "/invite",
            "/edit",
            "/status",
            "/publish",
            "/read",
            "/report",
          ].includes(req.path)) ||
          (/^\d+$/.test(scope) && /^\/pdf\/\d+$/.test(req.path)),
        "Action not permitted",
        403,
      );
      const account = await one(
        "SELECT id as clinic,slug,email,profile FROM clinics WHERE id=$1 AND slug IS NOT NULL",
        scope,
      );
      check(account, "Clinic unavailable", 404);
      req.user = { ...account, patient: null, platform: true };
      return next();
    }

    const token = digest(
      req.headers.cookie?.match(/(?:^|; *)session=([a-f0-9]+)/)?.[1] || "",
    );
    const session = await one(
      "SELECT clinic,patient,slug,profile,email FROM sessions JOIN clinics ON clinics.id=clinic WHERE token=$1 AND expires>now()",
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

  app.use("/api", async (req, res, next) => {
    if (!req.user.patient && (req.method === "POST" || req.user.platform)) {
      await query(
        "INSERT INTO admin_activity(clinic,actor,action,target) VALUES($1,$2,$3,$4)",
        req.user.clinic,
        req.user.platform ? "Platform" : "Clinic",
        req.method + " " + req.path,
        String(req.body?.id || req.body?.code || "").slice(0, 60),
      );
    }
    next();
  });
  app.post("/api/edit", admin, async (req, res) => {
    const { clinic } = req.user,
      b = req.body;
    if (b.kind === "person") {
      const p = await one(
        "SELECT email FROM patients WHERE clinic=$1 AND code=$2",
        clinic,
        b.code,
      );
      check(p, "Patient unavailable", 404);
      const email =
        p.email && !p.email.startsWith("deleted-")
          ? str(b.email, 200).toLowerCase()
          : p.email;
      if (email !== p.email)
        check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Invalid email");
      await query(
        "UPDATE patients SET name=$1,email=$2 WHERE code=$3 AND clinic=$4",
        str(b.name),
        email,
        b.code,
        clinic,
      );
    } else if (b.kind === "owner") {
      check(req.user.platform, "Platform only", 403);
      const email = str(b.email, 200).toLowerCase();
      check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Invalid email");
      await query("UPDATE clinics SET email=$1 WHERE id=$2", email, clinic);
    } else {
      const row = await one(
        "SELECT body,kind FROM entries WHERE clinic=$1 AND id=$2",
        clinic,
        b.id,
      );
      check(row && row.kind === b.kind, "Item unavailable", 404);
      let patch;
      if (b.kind === "appointment") {
        check(
          ["Approved", "Rejected", "Pending"].includes(b.status) &&
            /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.slot) &&
            Number.isFinite(Date.parse(b.slot)),
        );
        const doctor = String(b.doctor);
        const selected =
          doctor === "0"
            ? { name: req.user.profile.provider }
            : await one(
                "SELECT name FROM doctors WHERE clinic=$1 AND id=$2 AND (available OR id=$3)",
                clinic,
                doctor,
                row.body.doctor || 0,
              );
        check(selected, "Doctor unavailable");
        patch = {
          doctor,
          doctorName: selected.name,
          slot: b.slot,
          status: b.status,
          reason: str(b.reason, 500),
        };
      } else {
        check(b.kind === "notice");
        patch = { message: str(b.message, 1000) };
      }
      await query(
        "UPDATE entries SET body=body || $1::jsonb WHERE clinic=$2 AND id=$3",
        JSON.stringify(patch),
        clinic,
        b.id,
      );
    }
    res.json({});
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

    const doctors = await query(
      "SELECT * FROM doctors WHERE clinic=$1 AND ($2::text IS NULL OR available) ORDER BY name",
      clinic,
      patient,
    );
    const tickets = await query(
      "SELECT id,description,category,status,reply,created FROM tickets WHERE clinic=$1 AND patient IS NOT DISTINCT FROM $2 ORDER BY id DESC",
      clinic,
      patient,
    );
    res.json({
      patient,
      profile,
      slug,
      people,
      platform: !!req.user.platform,
      activity: req.user.platform
        ? await query(
            "SELECT * FROM admin_activity WHERE clinic=$1 ORDER BY id DESC LIMIT 50",
            clinic,
          )
        : [],
      items,
      doctors,
      tickets,
      email: patient ? people[0].email : req.user.email,
    });
  });

  app.post("/api/doctor", admin, async (req, res) => {
    const b = req.body,
      args = [
        req.user.clinic,
        str(b.name),
        str(b.specialty),
        str(b.bio, 600, true),
        !!b.available,
      ];
    if (b.id)
      await query(
        "UPDATE doctors SET name=$2,specialty=$3,bio=$4,available=$5 WHERE clinic=$1 AND id=$6",
        ...args,
        b.id,
      );
    else
      await query(
        "INSERT INTO doctors(clinic,name,specialty,bio,available) VALUES($1,$2,$3,$4,$5)",
        ...args,
      );
    res.json({});
  });
  app.post("/api/report", async (req, res) => {
    const { category, description } = req.body;
    check(["Bug", "Feature request"].includes(category));
    await query(
      "INSERT INTO tickets(clinic,patient,category,description) VALUES($1,$2,$3,$4)",
      req.user.clinic,
      req.user.patient,
      category,
      str(description, 2000),
    );
    res.json({});
  });
  app.post(
    "/api/account",
    rateLimit({ windowMs: 600000, limit: 20 }),
    async (req, res) => {
      const { clinic, patient } = req.user,
        b = req.body;
      const current = patient
        ? await one(
            "SELECT secret FROM patients WHERE clinic=$1 AND code=$2",
            clinic,
            patient,
          )
        : await one("SELECT secret FROM clinics WHERE id=$1", clinic);
      check(
        current.secret ===
          (await password(b.current, current.secret.split(":")[0])),
        "Incorrect current password",
        403,
      );
      const remove = b.confirm === "DELETE";
      const email = remove
        ? "deleted-" + random()
        : str(b.email, 200).toLowerCase();
      check(
        remove || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),
        "Invalid email",
      );
      const secret = remove
        ? await password(random())
        : b.newPassword
          ? await password(b.newPassword)
          : current.secret;
      if (patient)
        await query(
          "UPDATE patients SET email=$1,secret=$2,name=CASE WHEN $3 THEN name ELSE $4 END WHERE clinic=$5 AND code=$6",
          email,
          secret,
          remove,
          remove ? "" : str(b.name),
          clinic,
          patient,
        );
      else
        await query(
          "UPDATE clinics SET email=$1,secret=$2,slug=CASE WHEN $3 THEN NULL ELSE slug END WHERE id=$4",
          email,
          secret,
          remove,
          clinic,
        );
      await query(
        "DELETE FROM sessions WHERE clinic=$1 AND (($2::text IS NULL AND $3) OR patient IS NOT DISTINCT FROM $2)",
        clinic,
        patient,
        remove,
      );
      res.clearCookie("session").json({});
    },
  );
  app.post("/api/invite", admin, async (req, res) => {
    const prefix = (req.user.profile.name || req.user.slug || "CLI")
      .replace(/[^a-z]/gi, "")
      .toUpperCase()
      .padEnd(3, "X")
      .slice(0, 3);
    let code;
    do {
      code = prefix + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
    } while (
      await one(
        "SELECT code FROM patients WHERE clinic=$1 AND code=$2",
        req.user.clinic,
        code,
      )
    );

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
    const doctor = String(req.body.doctor || "0");
    const provider =
      doctor === "0"
        ? { name: req.user.profile.provider }
        : await one(
            "SELECT name FROM doctors WHERE id=$1 AND clinic=$2 AND available",
            doctor,
            clinic,
          );
    check(provider, "Doctor unavailable");

    check(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(slot) &&
        Number.isFinite(Date.parse(slot)),
      "Invalid appointment date",
    );
    check(
      !(await one(
        "SELECT id FROM entries WHERE clinic=$1 AND kind='appointment' AND body->>'slot'=$2 AND coalesce(body->>'doctor','0')=$3 AND body->>'status'='Approved'",
        clinic,
        slot,
        doctor,
      )),
      "Slot already booked",
      409,
    );
    const result = await add(clinic, patient, "appointment", {
      slot,
      doctor,
      doctorName: provider.name,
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
      "UPDATE entries SET body=jsonb_set(body,'{status}',to_jsonb($1::text)) || CASE WHEN $1='Paid' THEN jsonb_build_object('paidAt',now()) ELSE '{}'::jsonb END WHERE id=$2 AND clinic=$3 AND kind=$4 AND body->>'status'=$5 RETURNING patient,body",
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

    const old = b.id
      ? await one(
          "SELECT * FROM entries WHERE id=$1 AND clinic=$2 AND kind=$3",
          b.id,
          clinic,
          kind,
        )
      : null;
    if (b.id) check(old, "Item unavailable", 404);
    let data,
      patient = old ? old.patient : b.patient;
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
        const prescriber =
          b.doctor && b.doctor !== "0" && b.doctor !== "keep"
            ? await one(
                "SELECT name,specialty FROM doctors WHERE clinic=$1 AND id=$2",
                clinic,
                b.doctor,
              )
            : {
                name: profile.provider,
                specialty: profile.specialty,
                license: profile.license,
              };
        check(prescriber, "Unknown doctor");
        const attachment = b.attachment || old?.body.attachment || "";
        check(
          !attachment ||
            (/^data:(image\/(png|jpeg)|application\/pdf);base64,[\w+/=]+$/.test(
              attachment,
            ) &&
              attachment.length < 2100000),
          "Invalid attachment",
        );
        data = {
          prescriber: b.doctor === "keep" ? old?.body.prescriber : prescriber,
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
          taxRate: b.tax,
          currency: old?.body.currency || profile.currency,
          status: "Due",
        };
      }
    }

    if (old) {
      if (kind === "invoice") {
        check(["Paid", "Due"].includes(b.status));
        data.status = b.status;
        if (data.status === "Paid")
          data.paidAt =
            old.body.status === "Paid"
              ? old.body.paidAt
              : new Date().toISOString();
      }
      const changed = await one(
        "UPDATE entries SET body=$1 WHERE clinic=$2 AND id=$3 AND body=$4::jsonb RETURNING id",
        JSON.stringify(data),
        clinic,
        b.id,
        JSON.stringify(old.body),
      );
      check(changed, "Entry changed. Refresh and retry.", 409);
      return res.json(changed);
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
    const p = row.body.prescriber;
    require("./pdf")(
      res,
      row,
      p
        ? {
            ...profile,
            provider: p.name,
            specialty: p.specialty,
            license: p.license,
          }
        : profile,
    );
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
