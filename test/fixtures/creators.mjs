/* A made-up creators file for the tests: two creators who do not exist and four takes that
   were never said. Built from the roster so its spec ids are always real. */
export function creatorFixture(specs) {
  const hunter = specs.filter(s => s.class === "Hunter");
  const mage = specs.find(s => s.class === "Mage");
  return {
    watch: { since: "2026-12-01" },
    creators: [
      { id: "test-hunter", name: "Test Hunter", kind: "specialist", class: "Hunter", specs: [hunter[0].id], credential: "Made-up guide writer, for the tests only.",
        links: { youtube: "https://www.youtube.com/@example", guide: "https://www.icy-veins.com/wow-forever/example" }, channelId: "UC" + "a".repeat(22), approved: "2026-12-07" },
      { id: "test-general", name: "Test General", kind: "general", credential: "Made-up tier-list channel, for the tests only.",
        links: { youtube: "https://www.youtube.com/@example2" }, channelId: "UC" + "b".repeat(22), approved: "2026-12-07" }
    ],
    takes: [
      { id: "hunter-old", creator: "test-hunter", spec: hunter[0].id, date: "2026-12-02", url: "https://www.youtube.com/watch?v=aaaaaaaaaaa", text: "An older made-up read of the spec.", supersededBy: "hunter-new" },
      { id: "hunter-new", creator: "test-hunter", spec: hunter[0].id, date: "2026-12-05", url: "https://www.youtube.com/watch?v=bbbbbbbbbbb", text: "A newer made-up read of the spec." },
      { id: "general-hunter", creator: "test-general", class: "Hunter", date: "2026-12-06", url: "https://youtu.be/ccccccccccc", text: "A made-up read of the whole class." },
      { id: "general-mage", creator: "test-general", spec: mage.id, date: "2026-12-06", url: "https://www.wowhead.com/forever/guide/example", text: "A made-up read from a written page." }
    ],
    seen: [
      { video: "aaaaaaaaaaa", creator: "test-hunter", date: "2026-12-02", outcome: "takes" },
      { video: "ddddddddddd", creator: "test-general", date: "2026-12-03", outcome: "not-forever" }
    ]
  };
}
