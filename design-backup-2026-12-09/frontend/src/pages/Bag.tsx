import { Link } from 'react-router-dom'
import { CartLineRow } from '../components/CartDrawer'
import TotalsBox from '../components/Totals'
import { Empty } from '../components/ui'
import { useCart } from '../context/cart'

export default function Bag() {
  const { cart } = useCart()
  if (!cart || cart.items.length === 0)
    return (
      <Empty title="Your bag is empty">
        <Link to="/shop" className="btn-primary mt-2">Explore the collection</Link>
      </Empty>
    )
  const blocked = cart.items.some((i) => !i.available)
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[1fr_360px]">
      <div>
        <h1 className="text-4xl text-maroon-700">Your bag</h1>
        <div className="mt-4 divide-y divide-ink/10">
          {cart.items.map((l) => (
            <CartLineRow key={l.id} line={l} />
          ))}
        </div>
      </div>
      <aside className="card h-fit space-y-4 p-5">
        <TotalsBox totals={cart.totals} note="Final GST split is calculated from your delivery state at checkout." />
        <Link to="/checkout" className={`btn-primary w-full ${blocked ? 'pointer-events-none opacity-50' : ''}`}>
          Checkout
        </Link>
        {blocked && <p className="text-xs text-red-700">Remove unavailable items to continue.</p>}
      </aside>
    </div>
  )
}
