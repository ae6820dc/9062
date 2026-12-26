// News R9 source order defines the numeric IDs.
window.dictionaryConfig = Object.freeze({
  programId: "3a13e4ddcc52bf80",
  storageKey: "dd24139be3d35454",
  databaseKey: "3401844f8f3984dc",
  locale: "ne-NP",
  files: ["nepali-dictionary-01.txt", "nepali-dictionary-02.txt", "nepali-dictionary-03.txt", "nepali-dictionary-04.txt", "nepali-dictionary-05.txt", "nepali-dictionary-06.txt", "nepali-dictionary-07.txt", "nepali-dictionary-08.txt"],
  expectedCount: 100000,
  hunspell: false,
  strict: true,
  lowercase: false,
  nfc: false,
  validateParts: true,
  pattern: /^(?=\p{L})(?:(?=[\p{L}\p{M}])\p{Script_Extensions=Devanagari}|[\u200c\u200d])+$/u
});
