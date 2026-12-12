/** Разбор CSV-выписок: разделитель «;» или «,», кавычки, даты 22.10.2026 и 2026-10-22, суммы «-7 600,00». */

export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim()); cell = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

export function parseAmount(s: string): number | null {
  const clean = s.replace(/\s| /g, "").replace(/[^\d,.\-+−]/g, "").replace("−", "-");
  const normalized = clean.includes(",") && !clean.includes(".") ? clean.replace(",", ".") : clean.replace(/,/g, "");
  const v = Number(normalized);
  return Number.isFinite(v) && normalized !== "" ? v : null;
}

export function parseDateCell(s: string): string | null {
  let m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Угадываем колонки по заголовкам, чтобы пользователю оставалось только проверить. */
export function guessColumns(header: string[]) {
  const find = (re: RegExp) => header.findIndex((h) => re.test(h.toLowerCase()));
  return {
    date: find(/дата|date|күні|күн/),
    description: find(/описан|назнач|merchant|description|детал|контрагент|сипаттама|атауы/),
    amount: find(/сумм|amount|sum|сома/),
    currency: find(/валют|currency|cur/),
  };
}

/** Шаблон CSV для скачивания: заголовки на языке интерфейса и пара примеров строк */
export function templateCsv(lang: "ru" | "en" | "kk", today: string): string {
  const head = { ru: "Дата;Описание;Сумма;Валюта", en: "Date;Description;Amount;Currency", kk: "Күні;Сипаттама;Сома;Валюта" }[lang];
  const d = today.split("-").reverse().join(".");
  return `${head}\n${d};MAGNUM CASH&CARRY;-15 800,00;KZT\n${d};STARBUCKS;-450,00;RUB\n${d};${lang === "en" ? "Salary" : lang === "kk" ? "Жалақы" : "Зарплата"};120 000,00;RUB\n`;
}
