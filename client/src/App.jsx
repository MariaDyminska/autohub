import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Catalog from './pages/Catalog.jsx';
import CarDetails from './pages/CarDetails.jsx';
import CreditCalculator from './pages/CreditCalculator.jsx';
import TradeIn from './pages/TradeIn.jsx';
import Checkout from './pages/Checkout.jsx';
import OrderDocument from './pages/OrderDocument.jsx';
import Profile from './pages/Profile.jsx';
import Admin from './pages/Admin.jsx';
import NotFound from './pages/NotFound.jsx';
import Compare from './pages/Compare.jsx';
import Picker from './pages/Picker.jsx';
import Favorites from './pages/Favorites.jsx';
import Stickers from './pages/Stickers.jsx';
import Privacy from './pages/Privacy.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="catalog" element={<Catalog />} />
          <Route path="cars/:id" element={<CarDetails />} />
          <Route path="compare" element={<Compare />} />
          <Route path="pidbir" element={<Picker />} />
          <Route path="favorites" element={<Favorites />} />
          <Route path="stickers" element={<Stickers />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="credit" element={<CreditCalculator />} />
          <Route path="trade-in" element={<TradeIn />} />
          <Route path="order/:carId" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
          <Route path="orders/:id/document" element={<ProtectedRoute><OrderDocument /></ProtectedRoute>} />
          <Route path="profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="admin" element={<ProtectedRoute admin><Admin /></ProtectedRoute>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
