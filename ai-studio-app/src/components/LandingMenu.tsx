import { BarChart3, BookOpen, CircleHelp, ClipboardList, Leaf, Menu, Recycle, Target, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import './LandingMenu.css';

const SECTIONS = [
  { id: 'background', label: 'RePACK Background', icon: BookOpen },
  { id: 'objectives', label: 'RePACK Objectives', icon: Target },
  { id: 'plastic-impact', label: 'Why Reduce Plastic?', icon: Leaf },
  { id: 'how-it-works', label: 'How EcoBox Works', icon: Recycle },
  { id: 'rules', label: 'Borrowing & Return Rules', icon: ClipboardList },
  { id: 'live-campus', label: 'Campus Impact', icon: BarChart3 },
  { id: 'committee', label: 'For the Committee', icon: Users },
  { id: 'faq', label: 'FAQs', icon: CircleHelp },
];

const MENU_GROUPS = [
  { label: 'About RePACK', icon: BookOpen, sections: ['background', 'objectives', 'plastic-impact'] },
  { label: 'EcoBox Guide', icon: Recycle, sections: ['how-it-works', 'rules', 'faq'] },
];

/** Homepage section navigation, available by mouse, touch and keyboard. */
export function LandingMenu({ desktopOnly = false }: { desktopOnly?: boolean }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const pinned = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const cancelClose = () => clearTimeout(closeTimer.current);
  const close = () => {
    cancelClose();
    pinned.current = false;
    setOpen(false);
  };
  const leave = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => {
      const focused = document.activeElement;
      if (!pinned.current && focused !== trigger.current && !panel.current?.contains(focused)) setOpen(false);
    }, 250);
  };

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const boundary = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 64) + 36;
      let current = '';
      for (const section of SECTIONS) {
        if ((document.getElementById(section.id)?.getBoundingClientRect().top ?? Infinity) <= boundary) current = section.id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const focusFirstLink = () => {
    cancelClose();
    pinned.current = true;
    setOpen(true);
    requestAnimationFrame(() => panel.current?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true }));
  };

  const sectionLink = (id: string) => {
    const section = SECTIONS.find((item) => item.id === id);
    if (!section) return null;
    const Icon = section.icon;
    return (
      <Link
        to={`/#${section.id}`}
        onClick={() => {
          close();
          const target = document.getElementById(section.id);
          target?.scrollIntoView({ block: 'start' });
          target?.setAttribute('tabindex', '-1');
          target?.focus({ preventScroll: true });
        }}
        aria-current={pathname === '/' && active === section.id ? 'location' : undefined}
      >
        <Icon size={19} className="landing-menu-item-icon" aria-hidden="true" />
        <span>{section.label}</span>
      </Link>
    );
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`landing-menu-trigger${desktopOnly ? ' landing-menu-desktop-only' : ''}`}
        aria-label="Homepage section menu"
        aria-expanded={open}
        aria-controls="homepage-sections"
        title="Explore homepage sections"
        onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          cancelClose();
          setOpen(true);
        }}
        onPointerLeave={leave}
        onClick={() => {
          cancelClose();
          pinned.current = !pinned.current;
          setOpen(pinned.current);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            focusFirstLink();
          }
        }}
        onBlur={leave}
      >
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
      {createPortal(
        <nav
          ref={panel}
          id="homepage-sections"
          aria-label="Homepage sections"
          className={`landing-section-menu${desktopOnly ? ' landing-menu-desktop-only' : ''}`}
          hidden={!open}
          onPointerEnter={cancelClose}
          onPointerLeave={leave}
          onFocus={cancelClose}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) close();
          }}
        >
          <div className="landing-section-menu-heading">
            <span className="font-semibold">Main</span>
            <span className="text-[14px] text-ink-3">Jump to a section</span>
          </div>
          <ul className="m-0 list-none p-2">
            {MENU_GROUPS.map(({ label, icon: Icon, sections }) => (
              <li key={label} className="landing-menu-group">
                <div className="landing-menu-group-title">
                  <Icon size={19} className="landing-menu-item-icon" aria-hidden="true" />
                  <span>{label}</span>
                </div>
                <ul className="landing-menu-subsections" aria-label={label}>
                  {sections.map((id) => <li key={id}>{sectionLink(id)}</li>)}
                </ul>
              </li>
            ))}
            <li>{sectionLink('live-campus')}</li>
            <li>{sectionLink('committee')}</li>
          </ul>
        </nav>,
        document.body
      )}
    </>
  );
}
