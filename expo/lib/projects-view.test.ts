import { expect, test } from "bun:test";

import { shortMoney, shortMoneySigned } from "./money";
import { filterProjects, greeting, healthTone, startingFilter, statusCount, statusPill } from "./projects-view";

const projects = [
  { name: "Big Sky Barn", place: "Bozeman, MT", status: "active" },
  { name: "Knowles Residence", place: null, status: "draft" },
  { name: "Old Mill", place: "Denver, CO", status: "archived" },
  { name: "Paused Job", place: null, status: "on_hold" },
];

test("a draft project counts as in setup, like the website's tab", () => {
  expect(statusCount(projects, "setup")).toBe(1);
  expect(filterProjects(projects, "setup", "").map((p) => p.name)).toEqual(["Knowles Residence"]);
});

test("search matches name or place in any letter case, inside the chosen status", () => {
  expect(filterProjects(projects, "all", "  DENVER ").map((p) => p.name)).toEqual(["Old Mill"]);
  expect(filterProjects(projects, "active", "denver")).toEqual([]);
  expect(filterProjects(projects, "all", "barn").map((p) => p.name)).toEqual(["Big Sky Barn"]);
});

test("the list opens on running jobs, or on everything when none is running", () => {
  expect(startingFilter(projects)).toBe("active");
  expect(startingFilter([{ status: "archived" }])).toBe("all");
});

test("money prints the way the website's dashboard does", () => {
  expect(shortMoney(374638.01)).toBe("$374.6K");
  expect(shortMoney(150000)).toBe("$150K");
  expect(shortMoney(1250000)).toBe("$1.3M");
  expect(shortMoney(950)).toBe("$950");
  expect(shortMoneySigned(-12500)).toBe("-$12.5K");
  expect(shortMoneySigned(350778.01)).toBe("+$350.8K");
});

test("unknown statuses and health values stay neutral", () => {
  expect(statusPill("__unknown__")).toBe("Other");
  expect(healthTone("__unknown__")).toBe("neutral");
  expect(healthTone("red")).toBe("red");
});

test("the greeting follows the phone's clock", () => {
  expect(greeting(new Date(2026, 11, 28, 9))).toBe("Good morning");
  expect(greeting(new Date(2026, 11, 28, 13))).toBe("Good afternoon");
  expect(greeting(new Date(2026, 11, 28, 19))).toBe("Good evening");
});
