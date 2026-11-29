'use client';
import styles from './CompanyTabs.module.css';

/** «Almacén» covers every company the person operates (owner 2026-11-28): the company is a tab
 * inside the page, never a separate access. Each tab's calls name their company to Odoo. */
export const UNIFIED_ACCESS = 'warehouses:all';
export type ScopeCompany = {id: string; name: string};

export function CompanyTabs({companies, selected, counts, onSelect, disabled=false}: {companies: readonly ScopeCompany[]; selected: string; counts?: Record<string, number | undefined>; disabled?:boolean; onSelect(id: string): void}) {
  return <div className={styles.tabs} role="tablist" aria-label="Empresa">
    {companies.map(c => {
      const n = counts?.[c.id];
      return <button key={c.id} disabled={disabled} type="button" role="tab" aria-selected={c.id === selected} className={styles.tab} onClick={() => onSelect(c.id)}>
        <span>{c.name}</span>{typeof n === 'number' && n > 0 && <span className={styles.count} aria-label={`${n} pendientes`}>{n}</span>}
      </button>;
    })}
  </div>;
}
