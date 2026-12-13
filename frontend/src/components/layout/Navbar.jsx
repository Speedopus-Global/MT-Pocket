import { useLocation } from 'react-router-dom';
import PillNav from './PillNav';
import { useAuth } from '../../context/AuthContext';

const logo = 'https://res.cloudinary.com/hyztwkou/image/upload/f_auto,q_auto,w_128/v1787051289/image_dqvclu.png';

export default function Navbar() {
  const { user } = useAuth();
  const location = useLocation();

  const NAV_ITEMS = [
    { label: 'How it works', href: '/#how-it-works' },
    { label: 'What We Offer', href: '/#what-we-offer' },
    { label: 'FAQ', href: '/#faq' },
    { label: 'Trust & Safety', href: '/#trust-safety' },
    { label: 'Marketplace', href: '/marketplace' },
  ];

  if (user) {
    NAV_ITEMS.push({ label: 'Dashboard', href: '/dashboard' });
  } else {
    NAV_ITEMS.push({ label: 'Log In', href: '/login' });
  }

  return (
    <>
      <div className="h-[72px]" aria-hidden="true" />
      <PillNav
        logo={logo}
        logoAlt="MT Pocket"
        items={NAV_ITEMS}
        logoHref={user ? '/dashboard' : '/'}
        activeHref={`${location.pathname}${location.hash}`}
      />
    </>
  );
}