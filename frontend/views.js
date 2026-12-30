import { revenue } from "./finance.js";
export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const hints = {
  email: "alex@example.com",
  provider: "Dr Mira Shah, MBBS",
  license: "Registration number",
  specialty: "Family medicine",
  address: "14 Park Road, Kolkata",
  phone: "+91 00000 00000",
  label: "Consultation",
  price: "750.00",
  title: "Preparing for your first visit",
  article: "What to bring and where to check in",
  reason: "Routine follow-up",
  diagnosis: "Clinical assessment",
  treatment: "Care provided during the visit",
  prescription:
    "Medicine, strength, dose, route, frequency and duration. Start each medicine on a new line.",
  notes: "Care instructions and follow-up advice",
  age: "35 years",
  review: "In two weeks",
};
export const field = (label, name, type = "text", value = "", extra = "") =>
  `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra.includes("placeholder") ? "" : `placeholder="${name === "name" ? (label === "Patient name" ? "Alex Morgan" : "Willow Family Clinic") : hints[name] || ""}"`} ${extra} ${extra.includes("optional") ? "" : "required"}></label>`;
const area = (label, name, max = 1000, optional = false) =>
  `<label>${label}<textarea placeholder="${hints[name] || ""}" name="${name}" maxlength="${max}" ${optional ? "" : "required"}></textarea></label>`;
export const btn = (text, action, cls = "quiet") =>
  `<button type="button" class="${cls}" data-action="${action}">${text}</button>`;
const brand = (c) =>
  `<div class="brand">${c?.logo ? `<img alt="" src="${esc(c.logo)}">` : "<i>✦</i>"}${esc(c?.name || "rxclic")}</div>`;
export function welcome(c, register) {
  return `<section class="landing"><div class="hero">${brand(c)}
<div><small>${c ? "PATIENT PORTAL" : "CLINIC MANAGEMENT"}</small>
<h1>${c ? "Your care,<br><em>in one place.</em>" : "Your clinic,<br><em>in sync.</em>"}</h1>
<p>${c ? esc([c.specialty, c.address, c.phone].filter(Boolean).join(" · ")) : "Manage appointments, prescriptions and billing in one private workspace."}</p></div>
<div class="art" aria-hidden="true"><div class="orbit"><b>+</b></div><div class="orbit second"><b>✦</b></div><strong>✳</strong></div>
<footer>${c ? "Powered by rxclic" : "From check-in to follow-up."}</footer></div>
<div class="access"><form id="auth"><div class="switch">${btn("Sign in", "signin", register ? "quiet" : "active")}${btn("Register", "register", register ? "active" : "quiet")}</div>
<small>${c ? "PATIENT ACCESS" : "CLINIC ADMIN"}</small><h2>${register ? "Create your account" : "Welcome back"}</h2>
<p>${c ? "Use the registration number issued by your clinic." : register ? "Set up your own clinic after registration." : "Sign in to manage your clinic."}</p>
${field("Email address", "email", "email", "", 'autocomplete="username"')}
${c ? field("Patient registration number", "code", "text", "", 'placeholder="WIL-8A42F1"') : ""}
${field("Password", "password", "password", "", 'minlength="10" maxlength="128" placeholder="At least 10 characters" autocomplete="' + (register ? "new" : "current") + '"')}
<button>${register ? "Create account" : "Sign in"} &nbsp; →</button>
<p class="hint">${c ? '<a href="/">Clinic administrator? Sign in here</a>' : "Patient? Open the personal clinic link provided by your clinic."}</p></form></div></section>`;
}
export function settings(c, slug) {
  return `<form id="settings"><h2>${slug ? "Clinic settings" : "Set up your clinic"}</h2>
${field("Clinic name", "name", "text", c.name)}${field("Patient portal URL · " + location.host + "/", "slug", "text", slug || "", slug ? "readonly" : 'pattern="[a-z0-9][a-z0-9-]{1,47}" placeholder="oak-clinic"')}
<p>Choose carefully. The portal URL stays fixed.</p>
${field("Provider name & credentials", "provider", "text", c.provider)}${field("Provider registration no. (optional)", "license", "text", c.license, "optional")}${field("Specialty (optional)", "specialty", "text", c.specialty, "optional")}
${field("Address", "address", "text", c.address)}${field("Contact phone", "phone", "tel", c.phone)}
<label>Billing currency<select name="currency">${["INR", "USD", "GBP", "EUR", "BDT", "AUD", "CAD", "AED"].map((x) => `<option ${c.currency === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
${field("Clinic logo · PNG or JPEG, up to 500 KB", "logo", "file", "", 'optional accept="image/png,image/jpeg"')}
${c.logo ? '<label><input type="checkbox" name="remove"> Remove existing logo</label>' : ""}
<button>Save clinic</button></form>`;
}
export const line = () =>
  `<div class="line">${field("Service", "label")}${field("Qty", "qty", "number", 1, 'min="1" max="1000"')}${field("Unit price", "price", "number", "", 'min="0" step=".01"')}${btn("×", "remove")}</div>`;
export function editor(kind, d, selected) {
  const patient = `<label>Patient<select name="patient" required><option value="">Choose patient</option>${d.people.map((p) => `<option value="${p.code}" ${p.code === selected ? "selected" : ""}>${esc(p.name)} · ${p.code}</option>`).join("")}</select></label>`;
  const forms = {
    invite: [
      "Register a patient",
      field("Patient name", "name"),
      "Generate registration number",
    ],
    appointment: [
      "Request appointment",
      field(
        "Date and time at clinic",
        "slot",
        "datetime-local",
        "",
        'min="' +
          new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 16) +
          '"',
      ) +
        `<label>Available doctor<select name="doctor"><option value="0">${esc(d.profile.provider)}</option>${d.doctors
          .filter((x) => x.available)
          .map(
            (x) =>
              `<option value="${x.id}">${esc(x.name)} · ${esc(x.specialty)}</option>`,
          )
          .join("")}</select></label>` +
        area("Reason for visit", "reason", 500),
      "Request appointment",
    ],
    record: [
      "Visit & prescription",
      patient +
        `<label>Prescribing doctor<select name="doctor"><option value="0">${esc(d.profile.provider)}</option>${d.doctors.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select></label>` +
        field(
          "Age at visit (optional)",
          "age",
          "text",
          "",
          "optional maxlength=24",
        ) +
        area("Diagnosis", "diagnosis", 500) +
        area("Treatment", "treatment") +
        area("Prescription", "prescription", 3000) +
        field(
          "Next review (optional)",
          "review",
          "text",
          "",
          "optional maxlength=50",
        ) +
        area("Patient instructions (optional)", "notes", 1000, true) +
        field(
          "Attachment · PDF or image, up to 1.5 MB",
          "attachment",
          "file",
          "",
          'optional accept="application/pdf,image/png,image/jpeg"',
        ),
      "Save & create prescription",
    ],
    invoice: [
      "Create invoice · " + d.profile.currency,
      patient +
        '<div id="lines">' +
        line() +
        "</div>" +
        btn("+ Add service", "add") +
        '<div class="row">' +
        field(
          "Discount amount",
          "discount",
          "number",
          0,
          'min="0" step=".01"',
        ) +
        field("Tax %", "tax", "number", 0, 'min="0" max="100" step=".01"') +
        '</div><strong id="total">Total 0.00</strong>',
      "Issue invoice",
    ],
    article: [
      "Publish article",
      field("Title", "title") + area("Article", "content", 5000),
      "Publish",
    ],
  };
  const [title, fields, submit] = forms[kind];
  return `<form id="${kind}"><h2>${title}</h2>${fields}<button>${submit}</button></form>`;
}
const labels = {
  overview: "Overview",
  people: "Patients",
  appointment: "Appointments",
  calendar: "Calendar",
  record: "Records & Rx",
  invoice: "Billing",
  revenue: "Revenue",
  activity: "Access log",
  article: "Articles",
  notice: "Notifications",
  doctors: "Doctors",
  reports: "Report & track",
  account: "My account",
  settings: "Settings",
};
export function dashboard(d, page, month, filter) {
  const admin = !d.patient,
    c = d.profile;
  const name = (code) => esc(d.people.find((p) => p.code === code)?.name);
  const items = (k) => d.items.filter((x) => x.kind === k);
  const unread = items("notice").filter((x) => !x.body.read).length;
  const actions = {
    people: "Register patient",
    appointment: "Request appointment",
    record: "New record",
    invoice: "New invoice",
    article: "Write article",
  };
  const action = (k) =>
    actions[k] && admin !== (k === "appointment")
      ? btn(
          "+ " + actions[k],
          "new:" + (k === "people" ? "invite" : k),
          "primary",
        )
      : "";
  const card = ({ id, kind, patient, created, body: b }) => {
    let content = "";
    const status = b.status
      ? `<span class="tag ${b.status}">${b.status}</span>`
      : "";
    const controls = (...values) =>
      values
        .map((s) =>
          btn(
            s === "Paid"
              ? "Mark paid"
              : s === "Approved"
                ? "Approve"
                : "Reject",
            "status:" + id + ":" + s,
          ),
        )
        .join("");
    const docs =
      btn("Download " + (kind === "invoice" ? "bill" : "Rx"), "pdf:" + id) +
      btn("Print", "print:" + id);
    if (kind === "appointment")
      content = `<h3>${esc(b.slot.replace("T", " · "))} ${status}</h3><p>${esc(b.doctorName || c.provider)} · ${esc(b.reason)}</p>${admin && b.status === "Pending" ? controls("Approved", "Rejected") : ""}`;
    if (kind === "article")
      content = "<h3>" + esc(b.title) + "</h3><p>" + esc(b.content) + "</p>";
    if (kind === "notice") content = (b.read ? "" : "● ") + esc(b.message);
    if (kind === "record")
      content = `<h3>${esc(b.diagnosis)}</h3><p>${esc(b.treatment)}</p><p><b>Rx</b> · ${esc(b.prescription)}</p>${b.review ? "<p>Next review · " + esc(b.review) + "</p>" : ""}<p>${esc(b.notes)}</p>${docs}${b.attachment ? btn("Attachment", "file:" + id) : ""}`;
    if (kind === "invoice")
      content = `<h3>Invoice #${id} · ${b.currency} ${(b.total / 100).toFixed(2)} ${status}</h3><p>${b.lines.map((l) => esc(l.label) + " × " + l.qty).join(" · ")}</p>${docs}${admin && b.status === "Due" ? controls("Paid") : ""}`;
    return `<article class="${kind}"><small>${patient ? name(patient) + " · " : ""}${new Date(created).toLocaleDateString()}</small>${content}${admin ? btn("Edit", "edititem:" + id) : ""}</article>`;
  };
  const list = (rows) =>
    rows.map(card).join("") ||
    "<article>No entries yet. New activity will appear here.</article>";
  const nav = Object.keys(labels).filter(
    (k) =>
      (k !== "activity" || d.platform) &&
      (!d.platform || k !== "account") &&
      (admin || !["people", "settings", "revenue"].includes(k)),
  );
  let body = "";

  if (page === "revenue" && admin) body = revenue(d);
  else if (page === "activity" && d.platform)
    body =
      "<p>Latest 50 requests, including attempted changes.</p>" +
      d.activity
        .map(
          (x) =>
            "<article>" +
            esc(new Date(x.created).toLocaleString()) +
            " · " +
            esc(x.actor) +
            " · " +
            esc(x.action) +
            " " +
            esc(x.target) +
            "</article>",
        )
        .join("");
  else if (page === "doctors") {
    body =
      (admin ? btn("+ Add doctor", "doctor", "primary") : "") +
      "<article><small>PRIMARY PROVIDER</small><h3>" +
      esc(c.provider) +
      "</h3>" +
      esc(c.specialty) +
      "</article>" +
      d.doctors
        .map(
          (x) =>
            "<article><small>" +
            (x.available ? "AVAILABLE" : "UNAVAILABLE") +
            "</small><h3>" +
            esc(x.name) +
            "</h3>" +
            esc(x.specialty) +
            "<p>" +
            esc(x.bio) +
            "</p>" +
            (admin ? btn("Edit profile", "doctor:" + x.id) : "") +
            "</article>",
        )
        .join("");
  } else if (page === "reports") {
    body =
      '<form id="report"><h3>Contact platform support</h3><p>Do not include patient details or passwords.</p><label>Request type<select name="category"><option>Bug</option><option>Feature request</option></select></label>' +
      area("What happened or what would help?", "description", 2000) +
      "<button>Submit report</button></form>" +
      d.tickets.map((x) => ticket(x)).join("");
  } else if (page === "account") {
    body =
      '<form id="account"><h3>Update account</h3>' +
      (admin ? "" : field("Patient name", "name", "text", d.people[0].name)) +
      field("Email", "email", "email", d.email) +
      field(
        "New password (optional)",
        "newPassword",
        "password",
        "",
        "optional minlength=10",
      ) +
      field("Current password", "current", "password") +
      "<button>Save and sign out</button></form><article><h3>Delete account</h3><p>Sign-in access will be permanently removed. Clinical history is retained. " +
      (admin
        ? "The clinic portal closes and all patients lose access."
        : "Contact your clinic for future access.") +
      "</p>" +
      btn("Delete my account", "erase") +
      "</article>";
  } else if (page === "overview") {
    body = `<div class="banner"><small>${admin ? "CLINIC WORKSPACE" : "PATIENT PORTAL"}</small><h2>Hello, ${admin ? esc(c.provider) : name(d.patient)}</h2>${admin ? btn("Copy patient portal link", "copy") + action("people") : action("appointment")}</div>
 <div class="stats">${(admin ? ["people", "appointment", "record", "invoice"] : ["appointment", "record", "invoice"]).map((k) => btn(labels[k] + "<strong>" + (k === "people" ? d.people.length : items(k).length) + "</strong>", "go:" + k, "stat")).join("")}</div>
 ${admin ? revenue(d, true) : ""}<h3>Recent appointment requests</h3>${list(items("appointment").slice(0, 4))}`;
  } else if (page === "people") {
    body =
      '<input id="search" placeholder="Search patients by name, email or number">' +
      d.people
        .map(
          (p) =>
            `<article><h3>${esc(p.name)}</h3><p>${esc(p.email || "Awaiting signup")} · ${p.code}</p>${btn("Copy invite", "copy:" + p.code)}${btn("Edit patient", "person:" + p.code)}${btn("History", "history:" + p.code)}${btn("+ Record", "new:record:" + p.code)}${btn("+ Bill", "new:invoice:" + p.code)}</article>`,
        )
        .join("") +
      (d.people.length
        ? ""
        : "<p>Register a patient to generate their number.</p>");
  } else if (page === "calendar") {
    const y = month.getFullYear(),
      m = month.getMonth(),
      days = new Date(y, m + 1, 0).getDate();
    body =
      btn("←", "prev") +
      " " +
      month.toLocaleString("en", { month: "long", year: "numeric" }) +
      " " +
      btn("→", "next") +
      '<div class="calendar">' +
      ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        .map((t) => "<small>" + t + "</small>")
        .join("") +
      "<div></div>".repeat(month.getDay()) +
      Array.from({ length: days }, (_, i) => {
        const date = [
          y,
          String(m + 1).padStart(2, "0"),
          String(i + 1).padStart(2, "0"),
        ].join("-");
        return btn(
          i +
            1 +
            "<br>" +
            items("appointment")
              .filter((a) => a.body.slot.startsWith(date))
              .map((a) => "●")
              .join(""),
          "day:" + date,
          "day",
        );
      }).join("") +
      "</div>";
  } else if (page === "settings") body = settings(c, d.slug);
  else
    body =
      (page === "notice" && unread ? btn("Mark all read", "read") : "") +
      list(items(page));
  if (filter)
    body =
      btn("← Back to patients", "go:people") +
      "<h2>" +
      name(filter) +
      "</h2>" +
      list(d.items.filter((x) => x.patient === filter));
  return `<div class="workspace"><aside>${brand(c)}<nav>${nav.map((k) => btn(labels[k] + (k === "notice" && unread ? " (" + unread + ")" : ""), "go:" + k, k === page ? "active" : "quiet")).join("")}</nav><footer>rxclic</footer></aside>
 <section class="panel">${d.platform ? "<small>PLATFORM ADMIN · " + esc(c.name) + "</small>" + btn("Edit owner email", "owner") : ""}<header><h2>${labels[page]}</h2><div>${action(page)}${btn("◐ Theme", "theme")}${d.platform ? btn("All clinics", "directory") + btn("Sign out", "exitdesk") : btn("Sign out", "logout")}</div></header>${body}</section></div>`;
}

export function ticket(x, manage = false) {
  return (
    "<article><small>#" +
    x.id +
    " · " +
    esc(x.category) +
    " · " +
    new Date(x.created).toLocaleDateString() +
    " · " +
    esc(x.status) +
    "</small><h3>" +
    esc(x.description) +
    "</h3>" +
    (manage
      ? "<p>" +
        esc(x.slug) +
        " / " +
        (x.owner ? "Clinic" : "Patient") +
        '</p><form id="support-' +
        x.id +
        '"><input type="hidden" name="id" value="' +
        x.id +
        '"><select name="status">' +
        ["Open", "In progress", "Resolved"]
          .map(
            (s) =>
              "<option " +
              (s === x.status ? "selected" : "") +
              ">" +
              s +
              "</option>",
          )
          .join("") +
        '</select><label>Response to reporter<textarea maxlength="2000" name="reply">' +
        esc(x.reply) +
        "</textarea></label><button>Save update</button></form>"
      : x.reply
        ? "<p>Support: " + esc(x.reply) + "</p>"
        : "") +
    "</article>"
  );
}
export function doctor(x = {}) {
  return (
    '<form id="doctor"><h2>Doctor profile</h2><input type="hidden" name="id" value="' +
    (x.id || "") +
    '">' +
    field("Doctor name", "name", "text", x.name) +
    field("Specialty", "specialty", "text", x.specialty) +
    '<label>Profile & hours<textarea name="bio" maxlength="600">' +
    esc(x.bio) +
    '</textarea></label><label><input type="checkbox" name="available" ' +
    (x.available !== false ? "checked" : "") +
    "> Available for bookings</label><button>Save doctor</button></form>"
  );
}
