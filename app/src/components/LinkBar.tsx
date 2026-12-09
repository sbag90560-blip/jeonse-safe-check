const LINKS = [
  {
    id: 'realtyprice',
    label: '공시가격',
    href: 'https://www.realtyprice.kr/',
    title: '부동산공시가격 알리미에서 주소로 공시가격 조회',
  },
  {
    id: 'molit',
    label: '실거래가',
    href: 'https://rt.molit.go.kr/',
    title: '국토교통부 실거래가 공개시스템에서 매매 시세 확인',
  },
  {
    id: 'iros',
    label: '등기부 열람',
    href: 'https://www.iros.go.kr/',
    title: '인터넷등기소에서 등기부등본 열람 (근저당 확인)',
  },
  {
    id: 'eais',
    label: '건축물대장',
    href: 'https://cloud.eais.go.kr/',
    title: '세움터에서 건축물대장 열람 (위반건축물·용도 확인)',
  },
];

export function LinkBar() {
  return (
    <div className="linkbar">
      <span className="linkbar-title">직접 확인하기</span>
      <div className="linkbar-row">
        {LINKS.map((link) => (
          <a
            key={link.id}
            className="linkbar-item"
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            title={link.title}
          >
            {link.label}
            <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                d="M4.5 2H10v5.5M10 2 2.5 9.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        ))}
      </div>
    </div>
  );
}
