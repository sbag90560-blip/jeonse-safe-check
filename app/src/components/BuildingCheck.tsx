import { formatDay } from '../lib/calc';
import { fmtMan } from '../lib/format';
import { hasDataKey, type ApiKeys, type BuildingSummary } from '../lib/publicApi';
import type { AddrInfo } from '../lib/types';

interface Props {
  addr: AddrInfo;
  keys: ApiKeys;
  building: BuildingSummary | null;
  loading: boolean;
  error: string | null;
  onFetch: () => void;
  onNeedKey: () => void;
}

export function BuildingCheck({ addr, keys, building, loading, error, onFetch, onNeedKey }: Props) {
  if (!hasDataKey(keys)) {
    return (
      <div className="auto">
        <div className="auto-head">
          <span className="auto-title">건축물대장 확인</span>
          <button type="button" className="auto-button" onClick={onNeedKey}>
            키 설정
          </button>
        </div>
        <p className="auto-hint">
          공공 API 키를 넣으면 위반건축물·주용도·사용승인일을 자동으로 확인해요. 지금은{' '}
          <a className="inline-link" href="https://cloud.eais.go.kr/" target="_blank" rel="noopener noreferrer">
            세움터
          </a>
          에서 열람할 수 있어요.
        </p>
      </div>
    );
  }

  if (!addr.bun) {
    return (
      <div className="auto">
        <div className="auto-head">
          <span className="auto-title">건축물대장 확인</span>
        </div>
        <p className="auto-hint">지번이 있는 주소로 검색하면 건축물대장을 확인할 수 있어요.</p>
      </div>
    );
  }

  return (
    <div className="auto">
      <div className="auto-head">
        <span className="auto-title">건축물대장 확인</span>
        <button type="button" className="auto-button" onClick={onFetch} disabled={loading}>
          {loading ? '확인 중…' : building ? '다시 확인' : '확인'}
        </button>
      </div>

      {error && <p className="auto-error">{error}</p>}

      {building && (
        <dl className="mini-kv">
          <div>
            <dt>위반건축물</dt>
            <dd className={building.violation === true ? 'is-danger' : ''}>
              {building.violation === true ? '표기 있음' : building.violation === false ? '없음' : '확인 필요'}
            </dd>
          </div>
          <div>
            <dt>주용도</dt>
            <dd>{building.mainPurps || '-'}</dd>
          </div>
          <div>
            <dt>사용승인일</dt>
            <dd>{building.useAprDay ? formatDay(building.useAprDay) : '-'}</dd>
          </div>
          <div>
            <dt>세대수</dt>
            <dd>{building.households > 0 ? `${building.households}세대` : '-'}</dd>
          </div>
          <div>
            <dt>층수</dt>
            <dd>{building.floors || '-'}</dd>
          </div>
          {building.housePrice ? (
            <div>
              <dt>대장 주택가격</dt>
              <dd>{fmtMan(building.housePrice)}</dd>
            </div>
          ) : null}
        </dl>
      )}

      {building?.violation === true && (
        <p className="auto-error">
          위반건축물 표기가 있어요. 전세대출·보증보험이 거절되는 대표적인 사유이니 계약 전에 시정 여부를
          확인하세요.
        </p>
      )}

      {!building && !loading && !error && (
        <p className="auto-hint">이 지번의 건축물대장을 조회해 위반건축물·용도·사용승인일을 확인해요.</p>
      )}
    </div>
  );
}
