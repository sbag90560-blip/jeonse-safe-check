import type { AddrInfo, Region } from './types';

/** 지번 문자열 끝의 '123' / '123-4' / '산 123-4'를 본번·부번으로 나눈다. */
export function parseJibun(jibunAddress: string): { bun: string; ji: string; san: boolean } | null {
  const text = jibunAddress.trim();
  if (!text) return null;
  const match = text.match(/(?:^|\s)(산\s*)?(\d{1,4})(?:\s*-\s*(\d{1,4}))?\s*$/);
  if (!match) return null;
  const san = Boolean(match[1]);
  const bun = match[2].padStart(4, '0');
  const ji = (match[3] ?? '0').padStart(4, '0');
  return { bun, ji, san };
}

/** 법정동코드 10자리 → 시군구 5자리 + 법정동 5자리 */
export function splitBcode(bcode: string): { sigunguCd: string; bjdongCd: string } {
  const digits = bcode.replace(/\D/g, '');
  if (digits.length !== 10) return { sigunguCd: '', bjdongCd: '' };
  return { sigunguCd: digits.slice(0, 5), bjdongCd: digits.slice(5) };
}

/** PNU 19자리 = 법정동코드 10 + 토지구분 1(대지 1 / 산 2) + 본번 4 + 부번 4 */
export function makePnu(bcode: string, bun: string, ji: string, san: boolean): string {
  const digits = bcode.replace(/\D/g, '');
  if (digits.length !== 10 || !bun) return '';
  return `${digits}${san ? '2' : '1'}${bun}${ji || '0000'}`;
}

const CAPITAL_SIDO = new Set(['11', '28', '41']);

/** 법정동코드 앞 2자리로 수도권(서울·인천·경기)을 판별한다. 모르면 null. */
export function regionFromBcode(bcode: string): Region | null {
  const digits = bcode.replace(/\D/g, '');
  if (digits.length < 2) return null;
  const prefix = digits.slice(0, 2);
  if (CAPITAL_SIDO.has(prefix)) return 'capital';
  if (Number(prefix) >= 11 && Number(prefix) <= 50) return 'other';
  return null;
}

export interface PostcodeData {
  roadAddress?: string;
  jibunAddress?: string;
  autoJibunAddress?: string;
  buildingName?: string;
  bcode?: string;
  bname?: string;
  apartment?: string;
  zonecode?: string;
}

/** 다음 우편번호 서비스의 oncomplete 결과를 앱에서 쓰는 형태로 바꾼다. */
export function addrFromPostcode(data: PostcodeData): AddrInfo {
  const jibunAddress = (data.jibunAddress || data.autoJibunAddress || '').trim();
  const bcode = (data.bcode || '').trim();
  const { sigunguCd, bjdongCd } = splitBcode(bcode);
  const parsed = parseJibun(jibunAddress);
  const bun = parsed?.bun ?? '';
  const ji = parsed?.ji ?? '0000';
  const san = parsed?.san ?? false;
  return {
    roadAddress: (data.roadAddress || '').trim(),
    jibunAddress,
    buildingName: (data.buildingName || '').trim(),
    bcode,
    sigunguCd,
    bjdongCd,
    dongName: (data.bname || '').trim(),
    bun,
    ji,
    san,
    pnu: makePnu(bcode, bun, ji, san),
    apartment: data.apartment === 'Y',
    zonecode: (data.zonecode || '').trim(),
  };
}
