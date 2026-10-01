const PROVINCE_PREFIXES = [
  { prefix: "THÀNH PHỐ ", label: "Thành phố" },
  { prefix: "TỈNH ", label: "Tỉnh" },
] as const;

function titleCase(value: string) {
  return value
    .toLocaleLowerCase("vi")
    .replace(/(^|[\s(-])(\p{L})/gu, (_, sep: string, letter: string) =>
      sep + letter.toLocaleUpperCase("vi"),
    );
}

function splitProvince(raw: string) {
  const upper = raw.trim();
  for (const { prefix, label } of PROVINCE_PREFIXES) {
    if (upper.startsWith(prefix)) {
      return { kind: label, name: titleCase(upper.slice(prefix.length)) };
    }
  }
  return { kind: null, name: titleCase(upper) };
}

/** "THÀNH PHỐ HÀ NỘI" → "Hà Nội" */
export function formatProvince(raw: string | null | undefined) {
  if (!raw) return "";
  return splitProvince(raw).name;
}

/** "THÀNH PHỐ HÀ NỘI" → "Thành phố Hà Nội" */
export function formatProvinceFull(raw: string | null | undefined) {
  if (!raw) return "";
  const { kind, name } = splitProvince(raw);
  return kind ? `${kind} ${name}` : name;
}

/** Sort raw province names by their display name, Vietnamese collation. */
export function sortProvinces(provinces: string[]) {
  const collator = new Intl.Collator("vi");
  return [...provinces].sort((a, b) =>
    collator.compare(formatProvince(a), formatProvince(b)),
  );
}
