import type { ReactNode } from 'react'
import { JournalHeader } from './journal-header'
import './journal.css'

export default function JournalLayout({ children }: { children: ReactNode }) {
  return <>
    <JournalHeader />
    <main className="journal section">{children}</main>
    <footer className="journal-footer">Журнал о строительстве домов и загородной жизни</footer>
  </>
}
