import { PiggyBank, TrendingUp, Wallet, ArrowDownRight } from 'lucide-react'
import { formatINR } from '../data/dashboardMockData'
const icons = { wallet: Wallet, income: TrendingUp, expense: ArrowDownRight, savings: PiggyBank }
export default function SummaryCard({ card }) {
  const Icon = icons[card.icon]
  return <article className="card summary-card"><div className="card-header"><div className={`summary-icon ${card.tone}`}><Icon size={20} /></div></div><h2>{formatINR(card.value)}</h2><p>{card.label} · {card.note}</p></article>
}
