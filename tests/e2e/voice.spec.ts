import { expect, test } from "@playwright/test";
import { block, openToday, sheet, TODAY, TOMORROW } from "./day";
import { createPerson, planBlocks, savedBlocks } from "./people";
import { said, setUpVoice, speak, voiceButton } from "./voice";

test.use({ timezoneId: "Asia/Dhaka" });

let person: { id: string; email: string };
test.beforeEach(async () => {
  person = await createPerson();
});

test("someone speaks, checks the plan and adds it", async ({ page }) => {
  const voice = await setUpVoice(page, { agreed: false });
  voice.answer({
    heard: "আজ সন্ধ্যা ছয়টায় জিম, then read from 8 to 9:30",
    blocks: [
      said("জিম", TODAY, "18:00", "19:00", { lengthGiven: false }),
      said("Read", TODAY, "20:00", "21:30", { minutes: 90 }),
    ],
  });
  await openToday(page, person);
  await voiceButton(page).click();

  // Nobody is recorded before they know where the recording goes.
  const before = page.getByRole("dialog", { name: "Before you speak" });
  await expect(before.getByText("Google may use it to improve its products")).toBeVisible();
  await before.getByRole("button", { name: "Start speaking" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Listening" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  const dialog = page.getByRole("dialog", { name: "Is this right?" });
  await expect(dialog.getByRole("heading", { name: "Is this right?" })).toBeFocused();
  await expect(dialog.getByText("You said: আজ সন্ধ্যা ছয়টায় জিম")).toBeVisible();
  await expect(dialog.getByRole("listitem").first()).toContainText("18:00–19:00, 1h");
  await expect(dialog.getByText("You gave no length, so this is 1 hour.")).toHaveCount(1);
  expect(await voice.released()).toBe(1);
  expect(voice.asked).toHaveLength(1);
  expect(voice.asked[0]).toContain(TODAY);
  expect(voice.asked[0]).toContain("860");
  expect(await savedBlocks(person.id)).toEqual([]);

  await dialog.getByRole("button", { name: "Add 2 blocks" }).click();
  await expect(page.getByText("2 blocks added")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(block(page, "Read")).toBeVisible();
  expect(await savedBlocks(person.id)).toEqual([
    { day: TODAY, name: "জিম", plan_start: 1080, plan_end: 1140, area: null },
    { day: TODAY, name: "Read", plan_start: 1200, plan_end: 1290, area: null },
  ]);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("2 blocks removed again")).toBeVisible();
  expect(await savedBlocks(person.id)).toEqual([]);

  // Asked only once.
  await voiceButton(page).click();
  await expect(page.getByRole("dialog", { name: "Plan by voice" })).toBeVisible();
});

test("a taken time can be moved, and a missing one is asked for", async ({ page }) => {
  await planBlocks(person.id, [
    { day: TODAY, name: "Class", plan_start: 960, plan_end: 1020 },
    { day: TODAY, name: "Late film", plan_start: 1380, plan_end: 1500 },
  ]);
  const voice = await setUpVoice(page);
  voice.answer({
    heard: "Team meeting at 4, call the bank tomorrow for half an hour, sleep at midnight",
    blocks: [
      said("Team meeting", TODAY, "16:00", "17:00"),
      said("Call the bank", TOMORROW, null, null, { minutes: 30 }),
      said("Sleep", TOMORROW, "00:00", "08:00"),
    ],
  });
  await openToday(page, person);
  await speak(page);

  const dialog = page.getByRole("dialog", { name: "Is this right?" });
  await expect(dialog.getByText("Class is at that time, 16:00–17:00.")).toBeVisible();
  await expect(dialog.getByText("Late film is at that time, 23:00–01:00.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Pick a time first" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Move to 17:00" }).click();
  await expect(dialog.getByText("17:00–18:00, 1h")).toBeVisible();
  await dialog.getByRole("button", { name: "Remove Sleep" }).click();
  await dialog.getByRole("button", { name: "10:00", exact: true }).click();
  await dialog.getByRole("button", { name: "Add 2 blocks" }).click();

  await expect(page.getByText("2 blocks added")).toBeVisible();
  expect((await savedBlocks(person.id)).map(({ day, name, plan_start }) => [day, name, plan_start]))
    .toEqual([
      [TODAY, "Class", 960],
      [TODAY, "Team meeting", 1020],
      [TODAY, "Late film", 1380],
      [TOMORROW, "Call the bank", 600],
    ]);
});

test("what was understood can be changed first", async ({ page }) => {
  await planBlocks(person.id, [{ day: TOMORROW, name: "Class", plan_start: 540, plan_end: 600 }]);
  const voice = await setUpVoice(page);
  voice.answer({ heard: "Jim at 6", blocks: [said("Jim", TODAY, "18:00", "19:00")] });
  await openToday(page, person);
  await speak(page);

  const dialog = page.getByRole("dialog", { name: "Is this right?" });
  await dialog.getByRole("button", { name: "Change Jim" }).click();
  await expect(dialog.getByLabel("What")).toBeFocused();
  await dialog.getByLabel("What").fill("");
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(dialog.getByText("Give it a name.")).toBeVisible();
  await dialog.getByLabel("What").fill("Gym");
  await dialog.getByLabel("Day").fill(TOMORROW);
  await dialog.getByLabel("From").fill("09:30");
  await dialog.getByRole("button", { name: "Add block" }).click();

  // The new time is taken, which nobody could see before.
  await expect(dialog.getByText("Class is at that time, 09:00–10:00.")).toBeVisible();
  expect(await savedBlocks(person.id)).toHaveLength(1);
  await dialog.getByRole("button", { name: "Add block" }).click();
  await expect(page.getByText("Gym planned for tomorrow at 09:30")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`day=${TOMORROW}`));
  await expect(block(page, "Gym")).toBeVisible();
});

test("each thing that goes wrong has a way on", async ({ page }) => {
  const voice = await setUpVoice(page);
  await openToday(page, person);
  const title = (name: string) => page.getByRole("dialog", { name });

  await voice.setFake({ refusal: "NotAllowedError" });
  await voiceButton(page).click();
  await expect(title("The microphone is blocked")).toBeVisible();

  await voice.setFake({ refusal: "", sound: "" });
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(title("Nothing was heard")).toBeVisible();
  expect(voice.asked).toHaveLength(0);

  // The same recording goes again, so nobody has to repeat themselves.
  await voice.setFake({ sound: "sound" });
  voice.answer("offline");
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(title("No connection")).toBeVisible();
  voice.answer({ heard: "Hello there", blocks: [] });
  await page.getByRole("button", { name: "Send again" }).click();
  await expect(title("No plan was found in that")).toBeVisible();
  await expect(page.getByText("You said: Hello there")).toBeVisible();
  expect(voice.asked).toHaveLength(2);

  voice.answer("daily-limit");
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(title("No more voice today")).toBeVisible();
  await page.getByRole("button", { name: "Type it instead" }).click();
  await expect(title("Add to your day")).toBeVisible();
});

test("closing the window lets go of the microphone", async ({ page }) => {
  const voice = await setUpVoice(page);
  await openToday(page, person);
  await voiceButton(page).click();
  await expect(page.getByText("Listening")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(await voice.released()).toBe(1);
  expect(voice.asked).toHaveLength(0);
});

test("only people who may use it see the button", async ({ page }) => {
  await setUpVoice(page, { allowed: false });
  const answered = page.waitForResponse("**/functions/v1/plan-by-voice");
  await openToday(page, person);
  await answered;
  await expect(sheet(page)).toBeVisible();
  await expect(voiceButton(page)).toHaveCount(0);
});
