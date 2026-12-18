import { HashRouter, Navigate, Route, Routes } from 'react-router';
import { AppLayout } from './components/Layouts';
import { AuthProvider } from './lib/auth';
import { Catalog } from './pages/Catalog';
import { ListingDetail } from './pages/ListingDetail';
import { Login } from './pages/Login';
import { NewListing } from './pages/NewListing';
import { NotFound } from './pages/NotFound';
import { Profile } from './pages/Profile';
import { Register } from './pages/Register';

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/orders" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<AppLayout />}>
            <Route path="/orders" element={<Catalog key="order" kind="order" />} />
            <Route path="/orders/:id" element={<ListingDetail kind="order" />} />
            <Route path="/freelancers" element={<Catalog key="offer" kind="offer" />} />
            <Route path="/freelancers/:id" element={<ListingDetail kind="offer" />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/new" element={<NewListing />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
