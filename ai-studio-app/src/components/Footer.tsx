import { MessageCircle, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { whatsappUrl } from '../lib/format';
import { useSession } from '../lib/session';
import { Logo } from './ui';

export function Footer() {
  const { config } = useSession();
  const phone = config?.picPhone ?? '';
  return (
    <footer className="relative z-10 border-t border-line bg-paper pb-28 md:pb-0">
      <div className="mx-auto grid max-w-[1240px] gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-[38ch] text-[14.5px] leading-relaxed text-ink-3">
            A student-run reusable container programme at Universiti Malaya. Deposits are paid and refunded at a participating KK counter. This website does not process payments.
          </p>
        </div>
        <div>
          <p className="eyebrow">Programme</p>
          <ul className="mt-4 space-y-2.5 text-[14.5px]">
            <li><Link className="hover:underline" to="/map">Campus map and available containers</Link></li>
            <li><Link className="hover:underline" to="/login?mode=register">Create a student account</Link></li>
            <li><a className="hover:underline" href="/#rules">How the 3-day return period works</a></li>
            <li><a className="hover:underline" href="/#faq">Frequently asked questions</a></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow">Person in charge</p>
          {phone ? (
            <ul className="mt-4 space-y-2.5 text-[14.5px]">
              <li>
                <a className="inline-flex items-center gap-2 hover:underline" href={`tel:${phone.replace(/\s/g, '')}`}>
                  <Phone size={15} aria-hidden="true" /> <span className="num">{phone}</span>
                </a>
              </li>
              <li>
                <a
                  className="inline-flex items-center gap-2 hover:underline"
                  href={whatsappUrl(phone, 'Hi EcoBox PIC, I need help with my EcoBox account.')}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={15} aria-hidden="true" /> WhatsApp the committee
                </a>
              </li>
              <li><Link className="hover:underline" to="/login?next=/admin">Committee login</Link></li>
            </ul>
          ) : (
            <p className="mt-4 text-[14.5px] text-ink-3">Contact details load from the EcoBox server.</p>
          )}
        </div>
      </div>
      <div className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-2 border-t border-line px-4 py-5 text-[12.5px] text-ink-3 sm:px-6">
        <span>Fundamentals of Programming project · Java backend and web GUI</span>
        <span>Your location is only used to show your walking distance and is not saved.</span>
      </div>
    </footer>
  );
}
