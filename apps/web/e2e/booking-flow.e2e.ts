import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * The main journey through the real web app, API, and database. Sign-in uses the
 * stand-in from apps/api/tests/e2e-backend.ts. All names and contact details are made up.
 */
const AUTH_URL = "http://127.0.0.1:4101";
const PASSWORD = "correct-horse-battery";
const TIMEZONE = "Africa/Addis_Ababa";

// Three days from now at 10:00 in Addis Ababa, which is always UTC+3.
const day = new Date(Date.now() + (3 * 24 + 3) * 3_600_000).toISOString().slice(0, 10);

/** Next.js keeps the previous page mounted but hidden, so match only what is visible. */
function field(page: Page, label: string) {
  return page.getByLabel(label).filter({ visible: true });
}

async function newVisitor(browser: Browser, errors: string[]) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  return page;
}

/** Checks accessibility in both color schemes, and that a 320 px screen fits. */
async function checkPage(page: Page) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const found = violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`,
    );
    expect.soft(found, `${page.url()} in ${colorScheme} mode`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: "light" });

  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect.soft(width, `${page.url()} at 320 px`).toBeLessThanOrEqual(320);
  if (size) await page.setViewportSize(size);
}

/** Updates the README images, only when SCREENSHOTS is set. */
async function screenshot(page: Page, name: string) {
  if (process.env.SCREENSHOTS) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `../../docs/screenshots/${name}.png` });
  }
}

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Opens the link in the newest email to this address. */
async function openEmailLink(page: Page, email: string) {
  await page.goto(`${AUTH_URL}/auth/v1/verify?email=${encodeURIComponent(email)}`);
}

async function createAccount(page: Page, email: string) {
  await page.goto("/signup");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`Check ${email} for a confirmation link`)).toBeVisible();
}

/** Creates an account and confirms its email. */
async function signUp(page: Page, email: string) {
  await createAccount(page, email);
  await openEmailLink(page, email);
  await expect(page).toHaveURL(/\/account#?$/);
  await expect(page.getByText(email)).toBeVisible();
}

async function createBusiness(page: Page, name: string) {
  await page.goto("/business/new");
  await field(page, "Business name").fill(name);
  await field(page, "Phone").fill("+251911000001");
  await field(page, "Description (optional)").fill(
    "Home and office cleaning in Addis Ababa.",
  );
  await page.getByRole("button", { name: "Create business" }).click();
  await expect(page).toHaveURL(/\/owner\/services$/);
}

async function openEveryDay(page: Page, label: "open" | "working") {
  const days = page.getByRole("checkbox", { name: `: ${label}` });
  await expect(days).toHaveCount(7);
  for (const checkbox of await days.all()) await checkbox.check();
  await page.getByRole("button", { name: "Save hours" }).click();
  await expect(page.getByText("Hours saved.")).toBeVisible();
}

test("a guest booking goes from request to payment", async ({ browser }) => {
  const errors: string[] = [];
  const owner = await newVisitor(browser, errors);
  const guest = await newVisitor(browser, errors);
  const cleaner = await newVisitor(browser, errors);
  const rival = await newVisitor(browser, errors);
  let bookingUrl = "";

  await test.step("the owner signs up and sets up the business", async () => {
    await signUp(owner, "owner@example.com");
    await checkPage(owner);
    await createBusiness(owner, "Nile Clean");

    await field(owner, "Name").fill("Home cleaning");
    await field(owner, "Price (ETB)").fill("1200");
    await field(owner, "Duration (minutes)").fill("120");
    await owner.getByRole("button", { name: "Add service" }).click();
    await expect(owner.getByText("Home cleaning was added.")).toBeVisible();
    await checkPage(owner);

    await owner.goto("/owner/hours");
    await openEveryDay(owner, "open");
    await checkPage(owner);

    await owner.goto("/owner/team");
    await field(owner, "Full name").fill("Sara Example");
    await field(owner, "Phone").fill("+251911000002");
    await field(owner, "Email (optional)").fill("cleaner@example.com");
    await owner.getByRole("button", { name: "Add cleaner" }).click();
    await checkPage(owner);
    await owner.getByRole("link", { name: "Sara Example" }).click();
    await openEveryDay(owner, "working");
    await checkPage(owner);
  });

  await test.step("a guest requests a booking", async () => {
    await guest.goto("/");
    await checkPage(guest);
    await guest.goto("/businesses");
    await guest.getByRole("link", { name: "Nile Clean" }).click();
    await expect(guest.getByRole("button", { name: "Submit booking" })).toBeVisible();
    await checkPage(guest);
    await screenshot(guest, "business-page");

    await field(guest, `Preferred start (${TIMEZONE})`).fill(`${day}T10:00`);
    await field(guest, "Full name").fill("Abel Example");
    await field(guest, "Phone").fill("+251911000003");
    await field(guest, "Service address").fill("Example Street 12, Addis Ababa");
    await field(guest, "Instructions (optional)").fill("Ring the bell twice.");
    await guest.getByRole("button", { name: "Submit booking" }).click();
    await expect(
      guest.getByRole("heading", { name: "Booking requested" }),
    ).toBeFocused();
    await checkPage(guest);

    await guest.getByRole("link", { name: "View booking" }).click();
    await expect(guest.getByText("Pending", { exact: true })).toBeVisible();
    await expect(guest.getByText(`10:00 (${TIMEZONE})`).first()).toBeVisible();
    await checkPage(guest);
  });

  await test.step("the owner signs in again and assigns a cleaner", async () => {
    await owner.goto("/account");
    await owner.getByRole("button", { name: "Sign out" }).click();
    await expect(owner).toHaveURL(/\/login$/);
    await owner.goto("/owner");
    await expect(owner.getByRole("link", { name: /^Pending/ })).toHaveCount(0);

    await signIn(owner, "owner@example.com");
    await owner.getByRole("link", { name: "Open business workspace" }).click();
    await owner.getByRole("link", { name: /^Pending 1/ }).click();
    await expect(owner).toHaveURL(/\/owner\/bookings\?status=pending$/);
    await expect(owner.getByText("1 pending booking.")).toBeVisible();
    await checkPage(owner);

    await owner.getByRole("link", { name: "Home cleaning for Abel Example" }).click();
    await owner
      .getByRole("combobox", { name: "Cleaner" })
      .selectOption({ label: "Sara Example" });
    await checkPage(owner);
    await screenshot(owner, "approve-booking");
    await owner.getByRole("button", { name: "Confirm booking" }).click();
    await expect(owner.getByText("Booking confirmed.")).toBeVisible();
    bookingUrl = owner.url();
  });

  await test.step("another business cannot open the booking", async () => {
    await signUp(rival, "rival@example.com");
    await createBusiness(rival, "Rival Clean");
    await rival.goto(bookingUrl);
    await expect(rival.getByText("Booking not found.")).toBeVisible();
    await expect(rival.getByText("Abel Example")).toHaveCount(0);
  });

  await test.step("the cleaner does the job", async () => {
    await signUp(cleaner, "cleaner@example.com");
    await cleaner.getByRole("link", { name: "Open my jobs" }).click();
    await expect(cleaner.getByText("Ring the bell twice.")).toBeVisible();
    await expect(cleaner.getByText("+251911000003")).toHaveCount(0);
    await checkPage(cleaner);
    await screenshot(cleaner, "cleaner-jobs");

    await cleaner.getByRole("button", { name: "Start job", exact: true }).click();
    await cleaner.getByRole("button", { name: "Yes, start job" }).click();
    await expect(cleaner.getByText("Job started.")).toBeVisible();
    await cleaner.getByRole("button", { name: "Complete job", exact: true }).click();
    await cleaner.getByRole("button", { name: "Yes, complete job" }).click();
    await expect(cleaner.getByText("No jobs assigned to you right now.")).toBeVisible();
    await checkPage(cleaner);
  });

  await test.step("the owner records the payment", async () => {
    await owner.goto("/owner");
    await expect(owner.getByText("No payments recorded yet.")).toBeVisible();

    await owner.goto(bookingUrl);
    await owner.getByRole("button", { name: "Record ETB 1,200.00 as paid" }).click();
    await expect(owner.getByText("Payment recorded.")).toBeVisible();
    await expect(owner.getByText("Paid ETB 1,200.00 · Cash")).toBeVisible();
    await checkPage(owner);

    await owner.goto("/owner");
    await expect(owner.getByRole("link", { name: /^Completed 1/ })).toBeVisible();
    await expect(owner.getByText("ETB 1,200.00 from 1 booking")).toBeVisible();
    await checkPage(owner);
    await screenshot(owner, "owner-overview");
  });

  await test.step("the guest sees the result", async () => {
    await guest.reload();
    await expect(guest.getByText("Completed", { exact: true })).toBeVisible();
    await expect(guest.getByRole("button", { name: /cancel/i })).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});

test("a user gets a new confirmation link and resets a password", async ({
  browser,
}) => {
  const errors: string[] = [];
  const page = await newVisitor(browser, errors);
  const email = "forgetful@example.com";
  const newPassword = "another-horse-battery";
  const resend = page.getByRole("button", { name: "Send a new link" });

  await test.step("the confirmation email can be sent again", async () => {
    await createAccount(page, email);
    await resend.click();
    await expect(page.getByText("We sent a new link.")).toBeVisible();
    await checkPage(page);

    await signIn(page, email);
    await expect(page.getByText("Confirm your email first.")).toBeVisible();
    await resend.filter({ visible: true }).click();
    await expect(
      page.getByText("We sent a new link.").filter({ visible: true }),
    ).toBeVisible();
    await checkPage(page);

    await openEmailLink(page, email);
    await expect(page.getByText(email)).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  await test.step("an unknown email gets the same answer", async () => {
    await page.goto("/forgot-password");
    await field(page, "Email").fill("nobody@example.com");
    await page.getByRole("button", { name: "Send link" }).click();
    await expect(page.getByText("If nobody@example.com has an account")).toBeVisible();
  });

  await test.step("the emailed link sets a new password", async () => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Forgot password?" }).click();
    await expect(page.getByRole("heading", { name: "Forgot password" })).toBeVisible();
    await checkPage(page);
    await field(page, "Email").fill(email);
    await page.getByRole("button", { name: "Send link" }).click();
    await expect(page.getByText(`If ${email} has an account`)).toBeVisible();

    await openEmailLink(page, email);
    await expect(page).toHaveURL(/\/reset-password#?$/);
    await field(page, "New password").fill(PASSWORD);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page.getByText("different from your old one")).toBeVisible();
    await checkPage(page);
    await field(page, "New password").fill(newPassword);
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page.getByText("Your password was changed.")).toBeVisible();
    await page.getByRole("link", { name: "Go to your account" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  await test.step("the link and the old password no longer work", async () => {
    await openEmailLink(page, email);
    await expect(page.getByText("This link is invalid")).toBeVisible();
    await checkPage(page);

    await signIn(page, email);
    await expect(page.getByText("Sign-in failed.")).toBeVisible();
    await signIn(page, email, newPassword);
    await expect(page).toHaveURL(/\/account$/);
  });

  expect(errors).toEqual([]);
});
