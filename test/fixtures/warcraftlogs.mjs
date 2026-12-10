/* Made-up Warcraft Logs medians, so no test depends on what WCL printed on a given day.
   Two raids, a row for every DPS and healer spec in each. Scores repeat every seven specs, so
   ties occur inside a role, and the first scored spec has no parses in the second raid. */
export function logsFixture(specs) {
  const raids = [{ id: "test-hall", zone: 9001, name: "Test Hall" }, { id: "test-keep", zone: 9002, name: "Test Keep" }];
  const scored = specs.filter(s => s.role === "DPS" || s.role === "Healer");
  const medians = raids.flatMap(raid => scored.map((s, i) => {
    const none = raid.id === "test-keep" && i === 0;
    return { raid: raid.id, spec: s.id, score: none ? null : 40 + (i % 7) * 5.25, parses: none ? 0 : 100 + i * 37 };
  }));
  return { read: { on: "2026-12-01", by: "a test fixture" }, raids, medians };
}
