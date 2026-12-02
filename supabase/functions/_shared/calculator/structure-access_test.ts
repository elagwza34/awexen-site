import { assertEquals } from "jsr:@std/assert@1";
import { requiredStructureActions } from "./structure-access.ts";

Deno.test("draft edits and reordering do not require structural grants", () => {
  const before = { projects: [{ id: "a" }, { id: "b" }] };
  assertEquals(requiredStructureActions(before, { projects: [{ id: "b", title: "Edited" }, { id: "a" }] }), []);
});

Deno.test("draft additions and removals require independent permissions", () => {
  const before = { questions: [{ id: "a", options: [{ id: "1" }] }] };
  assertEquals(requiredStructureActions(before, { questions: [{ id: "a", options: [{ id: "1" }, { id: "2" }] }] }), ["create"]);
  assertEquals(requiredStructureActions(before, { questions: [{ id: "a", options: [] }] }), ["delete"]);
  assertEquals(requiredStructureActions(before, { questions: [{ id: "b", options: [{ id: "1" }] }] }), ["create","delete"]);
});

Deno.test("archiving requires delete and restoration requires create", () => {
  const live = { projects: [{ id: "a" }] };
  const archived = { projects: [{ id: "a", archived: true }] };
  assertEquals(requiredStructureActions(live, archived), ["delete"]);
  assertEquals(requiredStructureActions(archived, live), ["create"]);
});
