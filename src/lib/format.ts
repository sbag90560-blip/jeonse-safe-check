/** 금액(만원) → '2억 5,000만원' */
export function fmtMan(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.round(Math.abs(value));
  const eok = Math.floor(abs / 10000);
  const man = abs % 10000;
  if (abs === 0) return '0원';
  if (eok > 0 && man > 0) return `${sign}${eok}억 ${man.toLocaleString('ko-KR')}만원`;
  if (eok > 0) return `${sign}${eok}억원`;
  return `${sign}${man.toLocaleString('ko-KR')}만원`;
}

/** 금액(만원) → '2억 5,000' (단위 없이, 칩·라벨용) */
export function fmtManShort(value: number): string {
  const abs = Math.round(Math.abs(value));
  const eok = Math.floor(abs / 10000);
  const man = abs % 10000;
  if (abs === 0) return '0';
  if (eok > 0 && man > 0) return `${eok}억 ${man.toLocaleString('ko-KR')}`;
  if (eok > 0) return `${eok}억`;
  return man.toLocaleString('ko-KR');
}

/** 82.44 → '82.4%', 82 → '82%' */
export function fmtPct(value: number): string {
  if (!Number.isFinite(value)) return '-';
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

export function parseAmount(text: string): number {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Math.min(Number(digits), 9999999);
}
