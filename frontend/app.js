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
    headers: { "Content-Type": "application/json", "X-Workspace": slug },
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
    kind = f.id;
  const button = f.querySelector("button:not([type])");
  button.disabled = true;
  try {
    if (kind === "auth") await api("auth", { ...b, register, slug });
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
