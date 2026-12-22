/** The title bar of screens you can go back from. */

import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BackIcon } from '../kit/icons';

export function TitleBar({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const navigate = useNavigate();
  const { key } = useLocation();
  return (
    <header className="title-bar">
      {/* Opened from a link or a reload, there is nothing to go back to. */}
      <button type="button" className="icon-btn" aria-label="Back" onClick={() => (key === 'default' ? navigate('/') : navigate(-1))}>
        <BackIcon size={22} />
      </button>
      <h1>{title}</h1>
      <div className="title-bar__end">{children}</div>
    </header>
  );
}
