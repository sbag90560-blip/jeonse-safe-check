import { fmtMan } from './format';
import type { BuildingSummary } from './publicApi';
import type { Inputs, Result } from './types';

/* ------------------------------------------------------------------ *
 * 전세대출 보증 기준 진단
 * 대출 상품의 소득·연령·재직 조건은 넣지 않고, 집(담보·보증) 조건만 본다.
 * ------------------------------------------------------------------ */

export type LoanStatus = 'ok' | 'caution' | 'no';

export interface LoanCheck {
  id: string;
  name: string;
  /** 보증 비율 (예: 보증금의 100%) */
  ratio: string;
  /** 이 집에서 나올 수 있는 최대 금액 */
  limit: string;
  status: LoanStatus;
  reason: string;
}

const isCommercial = (building?: BuildingSummary | null) => {
  const use = building?.mainPurps ?? '';
  return /근린생활|근린시설|상업|업무|공장|창고/.test(use);
};

const won = (value: number) => fmtMan(Math.max(0, Math.round(value / 10) * 10));

/** HUG 보증(버팀목·안심전세) · 중기청 · 시중은행 · SGI 네 갈래로 본다. */
export function diagnoseLoans(
  input: Inputs,
  result: Result,
  building?: BuildingSummary | null,
): LoanCheck[] {
  const deposit = input.deposit;
  const housingPrice = result.housingPrice;
  const collateral = result.collateralValue;
  const senior = result.seniorTotal;
  const violation = building?.violation === true;
  const commercial = isCommercial(building);
  const nonApartment = input.houseType !== 'apartment' && input.houseType !== 'officetel';
  const depositCap = input.region === 'capital' ? 30000 : 20000;

  const checks: LoanCheck[] = [];

  /* 1) 청년 버팀목 · HUG 안심전세 (100% / 80%) */
  {
    const limitAmount = Math.min(deposit, depositCap, collateral - senior);
    let status: LoanStatus = 'ok';
    let reason = `보증금 ${won(deposit)}이 한도 ${won(depositCap)} 안이고, 선순위를 빼도 ${won(
      limitAmount,
    )}까지 나와요.`;
    if (violation) {
      status = 'no';
      reason = '건축물대장에 위반건축물 표기가 있어 보증을 받을 수 없어요.';
    } else if (commercial) {
      status = 'no';
      reason = `주용도가 ${building?.mainPurps || '근린생활시설'}이라 주거용 보증 대상이 아니에요.`;
    } else if (deposit > depositCap) {
      status = 'no';
      reason = `보증금이 ${input.region === 'capital' ? '수도권 3억' : '그 외 2억'} 한도를 넘어요.`;
    } else if (result.debtRatio > 100) {
      status = 'no';
      reason = `선순위 ${won(senior)}과 보증금을 합치면 담보인정가액의 ${Math.round(
        result.debtRatio,
      )}%라 한도를 넘어요.`;
    } else if (result.debtRatio > 85 || result.seniorRatio > 50) {
      status = 'caution';
      reason = `부채비율 ${Math.round(result.debtRatio)}%로 여유가 적어 한도가 깎이거나 보증료가 올라요.`;
    } else if (input.houseType === 'house' && !input.seniorKnown) {
      status = 'caution';
      reason = '다가구는 다른 세입자 보증금을 확인해야 한도가 확정돼요.';
    } else if (input.houseType === 'officetel') {
      status = 'caution';
      reason = '오피스텔은 계약서에 주거용 표기가 있어야 보증 대상이 돼요.';
    }
    checks.push({
      id: 'hug',
      name: '청년 버팀목 · HUG 안심전세',
      ratio: '보증금의 100%',
      limit: limitAmount > 0 ? `최대 ${won(limitAmount)}` : '한도 없음',
      status,
      reason,
    });
  }

  /* 2) 중소기업 취업청년 전세대출 (중기청 100%) */
  {
    const limitAmount = Math.min(deposit, 20000, housingPrice - senior);
    let status: LoanStatus = 'ok';
    let reason = `보증금 ${won(deposit)}이 2억 이내이고, 선순위를 더해도 집값을 넘지 않아요. (80%는 HF 기준 준용)`;
    if (violation) {
      status = 'no';
      reason = '위반건축물은 HUG 보증을 받을 수 없어요.';
    } else if (commercial) {
      status = 'no';
      reason = '주거용이 아닌 건축물은 대상이 아니에요.';
    } else if (deposit > 20000) {
      status = 'no';
      reason = '보증금 2억 원 이하만 대상이에요.';
    } else if (senior + deposit > housingPrice) {
      status = 'no';
      reason = `선순위 ${won(senior)}과 보증금 합계가 집값 ${won(housingPrice)}을 넘어요.`;
    } else if (senior + deposit > housingPrice * 0.9) {
      status = 'caution';
      reason = '집값의 90%에 가까워 보증 심사에서 한도가 줄 수 있어요.';
    }
    checks.push({
      id: 'sme',
      name: '중소기업 청년전세 (중기청)',
      ratio: '보증금의 100%',
      limit: limitAmount > 0 ? `최대 ${won(limitAmount)}` : '한도 없음',
      status,
      reason,
    });
  }

  /* 3) 시중은행 전세대출 (카카오·토스 등 HF 보증) */
  {
    const ltv = nonApartment ? 0.8 : 0.9;
    const limitAmount = Math.min(deposit * ltv, collateral - senior);
    let status: LoanStatus = 'ok';
    let reason = `HF 보증으로 보증금의 ${Math.round(ltv * 100)}%인 ${won(
      limitAmount,
    )}까지 가능해 보여요.`;
    if (violation) {
      status = 'no';
      reason = '위반건축물이면 HF 보증이 거절돼요.';
    } else if (limitAmount <= 0) {
      status = 'no';
      reason = `선순위 ${won(senior)}이 담보인정가액 ${won(collateral)}을 거의 다 차지해요.`;
    } else if (input.houseType === 'house') {
      status = 'caution';
      reason = '단독·다가구는 은행별 취급 제한이 있어요. 선순위 보증금 확인이 먼저예요.';
    } else if (nonApartment) {
      status = 'caution';
      reason = '비아파트(빌라·다세대)는 90% 청년전세 상품이 아니면 80%까지만 나와요.';
    } else if (result.jeonseRatio >= 90) {
      status = 'caution';
      reason = '전세가율이 90%에 가까워 한도가 깎일 수 있어요.';
    }
    checks.push({
      id: 'bank',
      name: '시중은행 전세대출 (HF 보증)',
      ratio: `보증금의 ${Math.round(ltv * 100)}%`,
      limit: limitAmount > 0 ? `최대 ${won(limitAmount)}` : '한도 없음',
      status,
      reason,
    });
  }

  /* 4) SGI 서울보증 전세대출 */
  {
    const capRatio = input.houseType === 'house' ? 0.8 : nonApartment ? 0.85 : 0.9;
    const limitAmount = Math.min(deposit, housingPrice * capRatio - senior);
    let status: LoanStatus = 'ok';
    let reason = `선순위와 보증금 합계가 집값의 ${Math.round(
      ((senior + deposit) / Math.max(housingPrice, 1)) * 100,
    )}%로 ${Math.round(capRatio * 100)}% 이내예요.`;
    if (violation) {
      status = 'no';
      reason = '위반건축물은 보증서 발급이 어려워요.';
    } else if (limitAmount <= 0) {
      status = 'no';
      reason = `선순위 ${won(senior)}이 집값의 ${Math.round(capRatio * 100)}%를 넘어요.`;
    } else if (input.houseType === 'house') {
      status = 'caution';
      reason = '단독·다가구는 취급이 제한적이고, 선순위 보증금까지 더해 80% 이내여야 해요.';
    } else if ((senior + deposit) / Math.max(housingPrice, 1) > 0.85) {
      status = 'caution';
      reason = '80~90% 구간이라 심사에 따라 금액이 줄 수 있어요.';
    }
    checks.push({
      id: 'sgi',
      name: 'SGI 서울보증 전세대출',
      ratio: nonApartment ? '시세의 85% 기준' : '시세의 90% 기준',
      limit: limitAmount > 0 ? `최대 ${won(limitAmount)}` : '한도 없음',
      status,
      reason,
    });
  }

  return checks;
}

/* ------------------------------------------------------------------ *
 * 소액임차인 최우선변제 (주택임대차보호법 시행령)
 * 보증금이 기준액 이하이면 경매로 넘어가도 일정 금액을 먼저 돌려받는다.
 * 월세가 있으면 환산보증금 = 보증금 + 월세 × 100 으로 본다.
 * ------------------------------------------------------------------ */

export interface SmallTenantResult {
  /** 지역 구분 이름 */
  area: string;
  /** 이 금액 이하가 소액임차인 */
  threshold: number;
  /** 최우선변제로 보호되는 금액 */
  protection: number;
  /** 판정에 쓴 보증금 (월세는 환산) */
  converted: number;
  covered: boolean;
}

export function smallTenantProtection(input: Inputs): SmallTenantResult {
  const address = input.address || '';
  const converted = input.rentMode === 'monthly' ? input.deposit + input.monthlyRent * 100 : input.deposit;

  if (address.includes('서울')) {
    return {
      area: '서울',
      threshold: 16500,
      protection: 5500,
      converted,
      covered: converted <= 16500,
    };
  }
  if (input.region === 'capital') {
    return {
      area: '수도권 과밀억제권역',
      threshold: 14500,
      protection: 4800,
      converted,
      covered: converted <= 14500,
    };
  }
  return {
    area: '광역시·그 외 지역',
    threshold: 8500,
    protection: 2800,
    converted,
    covered: converted <= 8500,
  };
}

/* ------------------------------------------------------------------ *
 * 전월세전환율 참고
 * ------------------------------------------------------------------ */

export interface ConversionResult {
  /** 가정한 연 전환율 (%) */
  rate: number;
  /** 월세를 보증금으로 환산한 금액 */
  monthlyAsDeposit: number;
  /** 환산보증금 = 보증금 + 월세 환산 */
  total: number;
  /** 집값 대비 환산보증금 비율(%) */
  ratio: number;
}

export function monthlyConversion(input: Inputs, result: Result, rate = 5): ConversionResult {
  const monthlyAsDeposit = Math.round((input.monthlyRent * 12) / (rate / 100));
  const total = input.deposit + monthlyAsDeposit;
  return {
    rate,
    monthlyAsDeposit,
    total,
    ratio: result.housingPrice > 0 ? (total / result.housingPrice) * 100 : 0,
  };
}
