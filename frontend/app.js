import { revenue } from "./finance.js";
let scope = "";
async function desk(rows) {
  d = null;
  scope = "directory";
  page = "overview";
  filter = "";
  const clinics = await api("directory");
  root.innerHTML =
    '<section class="panel"><header><h2>Platform administration</h2>' +
    btn("Sign out", "exitdesk") +
    "</header><h3>Clinics · " +
    clinics.length +
    '</h3><input id="search" placeholder="Search clinics and reports">' +
    clinics
      .map(
        (x) =>
          "<article><h3>" +
          esc(x.name) +
          "</h3><p>/" +
          esc(x.slug) +
          " · " +
          esc(x.email) +
          " · " +
          x.patients +
          " patients</p>" +
          btn("Manage clinic", "manage:" + x.id, "primary") +
          "</article>",
      )
      .join("") +
    "<h3>Support desk</h3>" +
    (rows.map((x) => ticket(x, true)).join("") || "No reports yet.") +
    "</section>";
}
document.addEventListener("change", (e) => {
  if (["period", "currency"].includes(e.target.id))
    document.querySelector(".income").outerHTML = revenue(
      d,
      false,
      document.querySelector("#currency").value,
      +document.querySelector("#period").value,
    );
});
function editItem(id) {
  const item = d.items.find((x) => x.id == id);
  const { kind, body: b, patient } = item;
  if (kind === "notice")
    return modal(
      '<form id="edit"><input type="hidden" name="kind" value="notice"><input type="hidden" name="id" value="' +
        id +
        '">' +
        field("Message", "message", "text", b.message) +
        "<button>Save message</button></form>",
    );
  modal(editor(kind, d, patient));
  const f = dialog.querySelector("form");
  f.dataset.edit = id;
  f.querySelector("h2").textContent = "Edit " + kind + " #" + id;
  const submit = f.querySelector("button:not([type])");
  submit.textContent = "Save changes";
  if (f.elements.patient) f.elements.patient.disabled = true;
  if (kind === "appointment" || kind === "invoice") {
    const options =
      kind === "invoice"
        ? ["Due", "Paid"]
        : ["Pending", "Approved", "Rejected"];
    submit.insertAdjacentHTML(
      "beforebegin",
      '<label>Status<select name="status">' +
        options.map((o) => "<option>" + o + "</option>").join("") +
        "</select></label>",
    );
    if (kind === "appointment") {
      f.elements.slot.removeAttribute("min");
      if (
        ![...f.elements.doctor.options].some((o) => o.value === b.doctor) &&
        b.doctor
      )
        f.elements.doctor.add(new Option(b.doctorName, b.doctor));
    }
  }
  if (kind === "record")
    f.elements.doctor.add(
      new Option("Keep original provider", "keep", true, true),
    );
  for (const [key, val] of Object.entries(b)) {
    const el = f.elements.namedItem(key);
    if (el && typeof val === "string" && key !== "attachment") el.value = val;
  }
  if (kind === "invoice") {
    f.querySelector("h2").textContent += " · " + b.currency;
    f.querySelector("#lines").innerHTML = b.lines.map(() => line()).join("");
    [...f.querySelectorAll(".line")].forEach((el, i) => {
      const l = b.lines[i];
      const fields = el.querySelectorAll("input");
      fields[0].value = l.label;
      fields[1].value = l.qty;
      fields[2].value = (l.price / 100).toFixed(2);
    });
    f.elements.discount.value = b.discount / 100;
    f.elements.tax.value =
      (b.taxRate ??
        Math.round((10000 * b.tax) / Math.max(1, b.subtotal - b.discount))) /
      100;
    total();
  }
}

import { ticket, doctor, field } from "./views.js";
import {
  esc,
  btn,
  welcome,
  settings,
  editor,
  dashboard,
  line,
} from "./views.js";
const root = document.querySelector("#app"),
  dialog = document.querySelector("dialog"),
  slug = location.pathname.split("/")[1];
let d,
  c,
  register = false,
  page = "overview",
  filter = "",
  timer,
  month = new Date();
month.setDate(1);
document.body.classList.toggle("dark", localStorage.theme === "dark");
function toast(message) {
  const t = document.querySelector("#toast");
  t.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => (t.textContent = ""), 4500);
}
function modal(html) {
  dialog.innerHTML = btn("Close ×", "close") + html;
  dialog.showModal();
}
async function api(route, data) {
  const res = await fetch("/api/" + route, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Workspace": slug,
      ...(scope ? { "X-Manage-Clinic": scope } : {}),
    },
    body: JSON.stringify(data),
  });
  if (res.ok && route.startsWith("pdf/")) return res.blob();
  const result = await res.json();
  if (!res.ok) {
    if (res.status === 401 && route !== "auth") {
      d = null;
      dialog.close();
      render();
      if (route !== "home") throw Error("Sign in again");
      return;
    }
    throw Error(result.error || "Please try again later");
  }
  return result;
}
function render() {
  root.innerHTML = !d
    ? welcome(c, register)
    : !d.slug
      ? '<section class="setup">' +
        btn("Sign out", "logout") +
        settings(d.profile) +
        "</section>"
      : dashboard(d, page, month, filter);
}
async function refresh() {
  d = await api("home");
  render();
}
async function start() {
  if (location.search === "?support") {
    root.innerHTML =
      '<section class="setup"><h2>rxclic support</h2><form id="support-login">' +
      field("Platform administrator", "email", "email") +
      field("Password", "key", "password") +
      "<button>Sign in</button></form></section>";
    return;
  }
  if (slug) c = await api("clinic/" + encodeURIComponent(slug));
  await refresh();
}
start().catch((e) => (root.textContent = e.message));
function read(file, max) {
  if (file.size > max) throw Error("Please choose a smaller file");
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
const cents = (v) => Math.round(Number(v) * 100);
function lines(form) {
  return [...form.querySelectorAll(".line")].map((el) => {
    const [label, qty, price] = el.querySelectorAll("input");
    return { label: label.value, qty: +qty.value, price: cents(price.value) };
  });
}
function total() {
  const f = document.querySelector("#invoice");
  if (!f) return;
  const subtotal =
    lines(f).reduce((v, l) => v + l.qty * l.price, 0) -
    cents(f.elements.discount.value);
  document.querySelector("#total").textContent =
    "Total " +
    (
      (subtotal +
        Math.round((subtotal * cents(f.elements.tax.value)) / 10000)) /
      100
    ).toFixed(2);
}
document.addEventListener("input", (e) => {
  if (e.target.id === "search")
    document
      .querySelectorAll("article")
      .forEach(
        (a) =>
          (a.hidden = !a.textContent
            .toLowerCase()
            .includes(e.target.value.toLowerCase())),
      );
  total();
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    b = Object.fromEntries(new FormData(f)),
    kind = f.getAttribute("id");
  const button = f.querySelector("button:not([type])");
  button.disabled = true;
  try {
    if (kind.startsWith("support-")) {
      const rows = await api("support", b);
      await desk(rows);
      return;
    }

    if (f.dataset.edit) b.id = f.dataset.edit;
    if (kind === "account") {
      await api(kind, b);
      location.assign("/" + slug);
      return;
    }
    if (kind === "edit" || (kind === "appointment" && b.id))
      await api("edit", kind === "edit" ? b : { ...b, kind });
    else if (["doctor", "report"].includes(kind)) await api(kind, b);
    else if (kind === "auth") await api("auth", { ...b, register, slug });
    else if (kind === "settings") {
      b.logo = b.logo.size
        ? await read(b.logo, 500000)
        : b.remove
          ? ""
          : d.profile.logo;
      await api("settings", b);
      page = "overview";
    } else if (kind === "invite" || kind === "appointment") {
      const result = await api(kind, b);
      if (!result) return;
      if (result.code) {
        modal(
          "<h2>Patient access</h2><p>Share both details privately. The patient needs the number for registration and every sign-in.</p><p>" +
            location.origin +
            "/" +
            d.slug +
            "</p><h3>" +
            result.code +
            "</h3>" +
            btn("Copy details", "copy:" + result.code),
        );
        await refresh();
        return;
      }
    } else {
      if (kind === "record")
        b.attachment = b.attachment.size
          ? await read(b.attachment, 1500000)
          : "";
      if (kind === "invoice") {
        b.lines = lines(f);
        b.discount = cents(b.discount);
        b.tax = cents(b.tax);
      }
      await api("publish", { ...b, kind });
    }
    dialog.close();
    await refresh();
    if (d && kind !== "auth") toast("Saved successfully");
  } catch (err) {
    if (dialog.open) {
      dialog.querySelector(".error")?.remove();
      f.insertAdjacentHTML(
        "beforeend",
        '<p class="error">' + esc(err.message) + "</p>",
      );
    } else toast(err.message);
  } finally {
    button.disabled = false;
  }
});
function download(url, file) {
  const link = document.createElement("a");
  link.href = url;
  link.download = file;
  link.click();
}
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const [a, id, value] = el.dataset.action.split(":");
  try {
    if (a === "manage") {
      scope = id;
      page = "overview";
      filter = "";
      return await refresh();
    }
    if (a === "directory") return await desk(await api("support", {}));
    if (a === "edititem") return editItem(id);
    if (a === "person" || a === "owner") {
      const p = a === "person" ? d.people.find((x) => x.code === id) : d;
      return modal(
        '<form id="edit"><input type="hidden" name="kind" value="' +
          a +
          '">' +
          (a === "person"
            ? '<input type="hidden" name="code" value="' +
              esc(id) +
              '">' +
              field("Patient name", "name", "text", p.name)
            : "") +
          (p.email && !p.email.startsWith("deleted-")
            ? field("Account email", "email", "email", p.email)
            : "") +
          "<button>Save changes</button></form>",
      );
    }
    if (a === "exitdesk") {
      await api("support", { logout: true });
      location.reload();
      return;
    }
    if (a === "doctor") return modal(doctor(d.doctors.find((x) => x.id == id)));
    if (a === "erase")
      return modal(
        '<form id="account"><h2>Delete account permanently?</h2>' +
          field("Current password", "current", "password") +
          field(
            "Type DELETE to confirm",
            "confirm",
            "text",
            "",
            'pattern="DELETE"',
          ) +
          "<button>Confirm deletion</button></form>",
      );
    if (a === "close") return dialog.close();
    if (a === "signin" || a === "register") register = a === "register";
    if (a === "logout") {
      await api("logout", {});
      d = null;
      register = false;
      page = "overview";
      filter = "";
    }
    if (a === "go") {
      page = id;
      filter = "";
      return await refresh();
    }
    if (a === "history") filter = id;
    if (a === "new") return modal(editor(id, d, value));
    if (a === "theme") {
      localStorage.theme = document.body.classList.toggle("dark")
        ? "dark"
        : "light";
      return;
    }
    if (a === "copy") {
      const message = location.origin + "/" + d.slug + (id ? "  •  " + id : "");
      try {
        await navigator.clipboard.writeText(message);
        el.textContent = "Copied ✓";
        setTimeout(
          () =>
            (el.textContent = id ? "Copy details" : "Copy patient portal link"),
          1800,
        );
      } catch {
        prompt("Copy this invitation", message);
      }
      return;
    }
    if (a === "add") {
      if (document.querySelectorAll(".line").length < 20)
        document
          .querySelector("#lines")
          .insertAdjacentHTML("beforeend", line());
      return;
    }
    if (a === "remove") {
      if (document.querySelectorAll(".line").length > 1)
        el.closest(".line").remove();
      return total();
    }
    if (a === "prev" || a === "next")
      month.setMonth(month.getMonth() + (a === "next" ? 1 : -1));
    if (a === "day")
      return modal(
        "<h2>" +
          id +
          "</h2>" +
          (d.items
            .filter(
              (x) => x.kind === "appointment" && x.body.slot.startsWith(id),
            )
            .map(
              (x) =>
                "<p>" +
                esc(x.body.slot.slice(11)) +
                " · " +
                esc(x.body.doctorName || d.profile.provider) +
                " · " +
                esc(d.people.find((p) => p.code === x.patient)?.name) +
                " · " +
                x.body.status +
                "</p>",
            )
            .join("") || "No appointments"),
      );
    if (a === "read" || a === "status") {
      await api(a, { id, status: value });
      return await refresh();
    }
    if (a === "file") {
      const url = d.items.find((x) => x.id == id).body.attachment;
      return download(url, "attachment." + url.split("/")[1].split(";")[0]);
    }
    if (a === "pdf" || a === "print") {
      const win = a === "print" ? window.open("", "_blank") : null;
      try {
        const url = URL.createObjectURL(await api("pdf/" + id));
        if (win) {
          win.location.href = url;
          win.onload = () => {
            try {
              win.print();
            } catch {}
          };
        } else
          download(
            url,
            (d.items.find((x) => x.id == id).kind === "invoice"
              ? "Invoice-"
              : "Prescription-") +
              id +
              ".pdf",
          );
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      } catch (err) {
        win?.close();
        throw err;
      }
      return;
    }
    render();
  } catch (err) {
    toast(err.message);
  }
});
window.addEventListener("focus", () => {
  if (
    d?.slug &&
    !dialog.open &&
    page !== "settings" &&
    !document.querySelector("#search")?.value
  )
    refresh().catch((e) => toast(e.message));
});
