const { chromium } = require("playwright");
async function run() {
  process.env.EMBEDDED = "1";
  const db = await require("../src/db")();
  const server = require("../src/server")(db).listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
    });
    page.setDefaultTimeout(4000);
    page.on("pageerror", console.error);
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const fill = async (fields) => {
      for (const [name, value] of Object.entries(fields))
        await page
          .locator('[name="' + name + '"]')
          .last()
          .fill(value);
    };
    const slug = "test-" + Date.now(),
      password = "demo-password";
    const base = "http://127.0.0.1:" + server.address().port;
    await page.goto(base);
    await page.locator("#auth").waitFor();
    await page.evaluate(() => document.fonts.ready);
    if (process.env.SCREENSHOT)
      await page.screenshot({ path: "docs/examples/landing.png" });
    await click("Register");
    await fill({ email: slug + "@example.com", password });
    await click("Create account →");
    await fill({
      name: "Oak Health",
      slug,
      provider: "Example",
      address: "Demo",
      phone: "123",
    });
    await click("Save clinic");
    await click("+ Register patient");
    await fill({ name: "Jane" });
    await click("Generate registration number");
    const code = await page.locator("dialog h3").innerText();
    await click("Close ×");
    await click("Patients");
    await click("+ Bill");
    await fill({ label: "Visit", price: "40" });
    await click("Issue invoice");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await click("+ Record");
    await fill({
      diagnosis: "Example",
      treatment: "Example",
      prescription: "Example",
    });
    await click("Save & create prescription");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "/" + slug);
    await click("Register");
    await fill({ email: "jane@example.com", code, password });
    await click("Create account →");
    await click("+ Request appointment");
    await fill({ slot: "2099-01-01T12:30", reason: "Visit" });
    await click("Request appointment");
    await page.locator("dialog").waitFor({ state: "hidden" });
    await click("Billing");
    const file = page.waitForEvent("download");
    await click("Download bill");
    console.log((await file).suggestedFilename());
    await click("Records & Rx");
    await page.getByText("Download Rx").waitFor();
    if (
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )
    )
      throw Error("mobile overflow");
    console.log("Browser workflow passed");
  } finally {
    await browser.close();
    server.close();
    await db.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exit(1);
});
