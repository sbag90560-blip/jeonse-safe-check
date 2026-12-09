export type HouseType = 'villa' | 'officetel' | 'apartment' | 'house';
export type PriceBasis = 'official' | 'market';
export type Region = 'capital' | 'other';
/** 전세 / 월세(반전세) 계약 */
export type RentMode = 'jeonse' | 'monthly';

/** 다음 우편번호 서비스로 고른 주소의 법정동 정보. 값이 없으면 빈 문자열. */
export interface AddrInfo {
  /** 도로명 주소 */
  roadAddress: string;
  /** 지번 주소 */
  jibunAddress: string;
  /** 건물명(단지명). 없으면 빈 문자열 */
  buildingName: string;
  /** 법정동코드 10자리 (시군구 5 + 법정동 5) */
  bcode: string;
  /** 시군구코드 5자리 */
  sigunguCd: string;
  /** 법정동코드 5자리 */
  bjdongCd: string;
  /** 법정동 이름 (예: 신천동) */
  dongName: string;
  /** 지번 본번 4자리 */
  bun: string;
  /** 지번 부번 4자리 */
  ji: string;
  /** 산 여부 */
  san: boolean;
  /** 필지고유번호 19자리. 지번을 못 읽었으면 빈 문자열 */
  pnu: string;
  /** 우편번호 서비스가 아파트 단지로 알려 준 주소 */
  apartment: boolean;
  zonecode: string;
}

/** 모든 금액 단위는 '만원' */
export interface Inputs {
  /** 집 주소 또는 단지명 (선택) */
  address: string;
  /** 주소 검색으로 확인한 법정동 정보 (직접 입력이면 null) */
  addr: AddrInfo | null;
  houseType: HouseType;
  /** 공동주택 동 (예: 101동). 숫자만 넣어도 된다 */
  dong: string;
  /** 공동주택 호 (예: 1203호). 숫자만 넣어도 된다 */
  ho: string;
  /** 수도권 여부 (HUG 보증금 한도 7억 / 그 외 5억) */
  region: Region;
  priceBasis: PriceBasis;
  /** 공시가격 또는 매매시세 */
  price: number;
  /** 내 보증금 */
  deposit: number;
  /** 전세 / 월세(반전세) */
  rentMode: RentMode;
  /** 월세 (만원). 전세면 0 */
  monthlyRent: number;
  /** 다가구: 나보다 먼저 들어온 다른 세입자 보증금 합계 */
  seniorDeposit: number;
  /** 다른 세입자 보증금을 집주인에게 확인했는지. 기본 false(미확인) */
  seniorKnown: boolean;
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
  /**
   * 단독·다가구에서 '앞 세입자 보증금 합계'가 이 금액 이하여야 HUG 기준을 넘지 않는다.
   * 그 외 주택 유형은 null.
   */
  seniorCap: number | null;
  /** 다른 세입자 보증금을 확인했는지 */
  seniorKnown: boolean;
  checks: CheckItem[];
}
