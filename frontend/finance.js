export function revenue(d, compact = false, selected = "", months = 6) {
  const invoices = d.items.filter((x) => x.kind === "invoice");
  const currencies = [
    ...new Set([d.profile.currency, ...invoices.map((x) => x.body.currency)]),
  ];
  const currency = currencies.includes(selected) ? selected : currencies[0];
  const rows = invoices.filter((x) => x.body.currency === currency);
  const paid = rows.filter((x) => x.body.status === "Paid");
  const money = (n) =>
    currency +
    " " +
    (n / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const sum = (list) => list.reduce((s, x) => s + x.body.total, 0);
  const date = (x) => new Date(x.body.paidAt || x.created);
  const now = new Date();
  const periods = Array.from({ length: months }, (_, i) => {
    const start = new Date(
      now.getFullYear(),
      now.getMonth() + i - months + 1,
      1,
    );
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    const matches = paid.filter((x) => date(x) >= start && date(x) < end);
    return {
      label: start.toLocaleDateString("en", {
        month: "short",
        year: "2-digit",
      }),
      amount: sum(matches),
      count: matches.length,
    };
  });
  const max = Math.max(1, ...periods.map((p) => p.amount));
  const metric = (label, value) =>
    "<div><small>" +
    label +
    "</small><strong>" +
    money(value) +
    "</strong></div>";
  return `<article class="income"><header><h3>Collections</h3>${compact ? '<button data-action="go:revenue">View revenue →</button>' : '<select aria-label="Currency" id="currency">' + currencies.map((c) => "<option " + (c === currency ? "selected" : "") + ">" + c + "</option>").join("") + '</select><select aria-label="Period" id="period">' + [3, 6, 12].map((n) => '<option value="' + n + '" ' + (months === n ? "selected" : "") + ">Last " + n + " months</option>").join("") + "</select>"}</header>
 <div class="metrics">${metric("This month", periods.at(-1).amount)}${metric("Collected · all time", sum(paid))}${metric("Outstanding · all time", sum(rows) - sum(paid))}</div>
 ${
   compact
     ? ""
     : `<h3>Monthly payments</h3>
 ${periods.map((p) => `<div class="bar"><span>${p.label}</span><svg height="18" width="100%" aria-hidden="true"><rect width="100%" height="18" rx="5" fill="var(--bg)"/><rect width="${(100 * p.amount) / max}%" height="18" rx="5" fill="var(--accent)"/></svg><b>${money(p.amount)}</b></div>`).join("")}
 <p>${periods.reduce((n, p) => n + p.count, 0)} payments · ${money(periods.reduce((n, p) => n + p.amount, 0))} collected in this period</p>
 <small>Paid invoice totals include tax and discounts. Expenses are not tracked. Dates use your local time.</small>
 ${paid.some((x) => !x.body.paidAt) ? "<p>Older payments without timestamps use invoice dates as estimates.</p>" : ""}`
 }</article>`;
}
