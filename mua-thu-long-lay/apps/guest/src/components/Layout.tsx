import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useContent } from '../state/content';
import { useSettings } from '../state/settings';
import { Icon, type IconName } from './Icon';
/** UC01: đồng hồ đếm ngược thời gian còn lại của phiên, ví dụ "Còn 0:42". */
function SessionCountdown() {
  const { t, sessionEndsAt } = useSettings();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (sessionEndsAt === null) return null;
  const left = Math.max(0, Math.ceil((sessionEndsAt - now) / 1000));
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return <span className="session-left">{t('app.sessionLeft', { time })}</span>;
}
/**
 * UC16 Thông báo khẩn (phía khách): hiện dải thông báo khi ban tổ chức đang bật thông báo.
 *
 * Khung trang cho điện thoại: thanh tiêu đề, dải thông báo khẩn, thanh tab dưới đáy.
 */
export function Layout() {
  const { t, tl } = useSettings();
  const { name, announcement } = useContent();
  const navigate = useNavigate();
  const tabs: { to: string; icon: IconName; label: string }[] = [
    { to: '/', icon: 'map', label: t('tab.map') },
    { to: '/gian', icon: 'stalls', label: t('tab.stalls') },
    { to: '/quet', icon: 'qr', label: 'QR' },
    { to: '/lich', icon: 'shows', label: t('tab.schedule') },
    { to: '/tem', icon: 'stamps', label: t('tab.stamps') },
  ];

  return (
    <div className="shell">
      <header className="topbar">
        <strong>{tl(name)}</strong>
        <div className="topbar-right">
          <SessionCountdown />
          <button className="icon-btn" aria-label={t('tab.settings')} onClick={() => navigate('/cai-dat')}>
            <Icon name="settings" />
          </button>
        </div>
      </header>
      {announcement && (
        <div className="announcement" role="alert">
          <strong>{t('app.announcement')}</strong>
          <span>{tl({ ...announcement.translations, vi: announcement.text_vi })}</span>
        </div>
      )}
      <main className="content">
        <Outlet />
      </main>
      <nav className="tabbar">
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.to === '/'} className={({ isActive }) => (isActive ? 'tab on' : 'tab')}>
            <Icon name={tab.icon} />
            <span>{tab.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
