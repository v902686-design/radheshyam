import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import Account from './pages/Account'
import AdminLayout from './pages/admin/AdminLayout'
import Dashboard from './pages/admin/Dashboard'
import AdminEngagement from './pages/admin/Engagement'
import { AdminConsultations, AdminNotifications, AdminSettings } from './pages/admin/Operations'
import { AdminOrderDetail, AdminOrders } from './pages/admin/Orders'
import { AdminProductEdit, AdminProducts } from './pages/admin/Products'
import Studio from './pages/admin/Studio'
import Bag from './pages/Bag'
import Catalog from './pages/Catalog'
import Checkout from './pages/Checkout'
import Home from './pages/Home'
import { MeasurementGuidePage, NotFound, Policy } from './pages/Info'
import Login from './pages/Login'
import OrderPage from './pages/OrderPage'
import ProductPage from './pages/ProductPage'
import VideoShopping from './pages/VideoShopping'
import Workshop from './pages/Workshop'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="shop" element={<Catalog />} />
          <Route path="p/:slug" element={<ProductPage />} />
          <Route path="bag" element={<Bag />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="orders/:orderNumber" element={<OrderPage />} />
          <Route path="login" element={<Login />} />
          <Route path="account" element={<Account />} />
          <Route path="video-shopping" element={<VideoShopping />} />
          <Route path="measurement-guide" element={<MeasurementGuidePage />} />
          <Route path="policies/:slug" element={<Policy />} />
          <Route path="workshop" element={<Workshop />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="orders/:orderNumber" element={<AdminOrderDetail />} />
          <Route path="products" element={<AdminProducts />} />
          <Route path="products/:id" element={<AdminProductEdit />} />
          <Route path="studio" element={<Studio />} />
          <Route path="consultations" element={<AdminConsultations />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="notifications" element={<AdminNotifications />} />
          <Route path="engagement" element={<AdminEngagement />} />
        </Route>
      </Routes>
    </>
  )
}
