import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError } from '../lib/api'
import type { Cart, Customization } from '../lib/types'

const CART_KEY = 'rs.cart'

interface CartState {
  cart: Cart | undefined
  cartId: string | null
  count: number
  drawerOpen: boolean
  setDrawerOpen: (open: boolean) => void
  addItem: (input: { product_id: string; variant_id: string; quantity?: number; customization?: Customization }) => Promise<Cart>
  updateQty: (itemId: string, quantity: number) => Promise<void>
  removeItem: (itemId: string) => Promise<void>
  reset: () => void
}

const CartContext = createContext<CartState | null>(null)

async function ensureCart(): Promise<string> {
  const existing = localStorage.getItem(CART_KEY)
  if (existing) return existing
  const cart = await api.post<Cart>('/api/cart')
  localStorage.setItem(CART_KEY, cart.id)
  return cart.id
}

export function CartProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [cartId, setCartId] = useState<string | null>(() => localStorage.getItem(CART_KEY))
  const [drawerOpen, setDrawerOpen] = useState(false)

  const query = useQuery({
    queryKey: ['cart', cartId],
    enabled: !!cartId,
    queryFn: async () => {
      try {
        return await api.get<Cart>(`/api/cart/${cartId}`)
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          localStorage.removeItem(CART_KEY)
          setCartId(null)
        }
        throw e
      }
    },
    refetchInterval: 60_000,
  })

  const setCart = useCallback((cart: Cart) => qc.setQueryData(['cart', cart.id], cart), [qc])

  const add = useMutation({
    mutationFn: async (input: Parameters<CartState['addItem']>[0]) => {
      const id = await ensureCart()
      setCartId(id)
      return api.post<Cart>(`/api/cart/${id}/items`, { quantity: 1, customization: {}, ...input })
    },
    onSuccess: setCart,
  })

  const addItem = useCallback((input: Parameters<CartState['addItem']>[0]) => add.mutateAsync(input), [add])

  const updateQty = useCallback(
    async (itemId: string, quantity: number) => {
      if (!cartId) return
      setCart(await api.patch<Cart>(`/api/cart/${cartId}/items/${itemId}`, { quantity }))
    },
    [cartId, setCart],
  )

  const removeItem = useCallback(
    async (itemId: string) => {
      if (!cartId) return
      setCart(await api.del<Cart>(`/api/cart/${cartId}/items/${itemId}`))
    },
    [cartId, setCart],
  )

  const reset = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['cart'] })
  }, [qc])

  const value = useMemo<CartState>(
    () => ({
      cart: query.data,
      cartId,
      count: query.data?.items.reduce((n, i) => n + i.quantity, 0) ?? 0,
      drawerOpen,
      setDrawerOpen,
      addItem,
      updateQty,
      removeItem,
      reset,
    }),
    [query.data, cartId, drawerOpen, addItem, updateQty, removeItem, reset],
  )
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart outside CartProvider')
  return ctx
}
