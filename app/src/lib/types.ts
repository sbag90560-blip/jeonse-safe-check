export type HouseType = 'villa' | 'officetel' | 'apartment' | 'house';
export type PriceBasis = 'official' | 'market';
export type Region = 'capital' | 'other';

/** 모든 금액 단위는 '만원' */
export interface Inputs {
  /** 집 주소 또는 단지명 (선택) */
  address: string;
  houseType: HouseType;
  /** 수도권 여부 (HUG 보증금 한도 7억 / 그 외 5억) */
  region: Region;
  priceBasis: PriceBasis;
  /** 공시가격 또는 매매시세 */
  price: number;
  /** 내 보증금 */
  deposit: number;
  /** 다가구: 나보다 먼저 들어온 다른 세입자 보증금 합계 */
  seniorDeposit: number;
  /** 등기부 을구 근저당 채권최고액 */
  mortgage: number;
}

export type Grade = 'safe' | 'caution' | 'danger';
export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface CheckItem {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface Clause {
  id: string;
  title: string;
  body: string;
}

export interface Result {
  /** HUG가 인정하는 주택가격 */
  housingPrice: number;
  /** 담보인정가액 = 주택가격 × 90% */
  collateralValue: number;
  seniorTotal: number;
  /** 보증한도 = 담보인정가액 − 선순위채권 (내 보증금의 최대치) */
  limit: number;
  /** 부채비율 = (근저당 + 선순위 + 내 보증금) ÷ 담보인정가액 */
  debtRatio: number;
  /** 선순위채권 비율 = 선순위채권 ÷ 주택가격 */
  seniorRatio: number;
  /** 전세가율 = 내 보증금 ÷ 주택가격 */
  jeonseRatio: number;
  depositCap: number;
  grade: Grade;
  title: string;
  verdict: string;
  /** 보증보험을 통과하는 최대 보증금 */
  maxDeposit: number;
  /** 부채비율 70% 이하로 내려가는 보증금 */
  comfortDeposit: number;
  /** 지금 보증금에서 남는 여유 (음수면 초과) */
  headroom: number;
  checks: CheckItem[];
}
