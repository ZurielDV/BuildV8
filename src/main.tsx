import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Layout } from './components/Layout';
import { AuthProvider } from './lib/auth';
import Home from './pages/Home';
import { Categories, CategoryPage, Search } from './pages/Browse';
import SoftwareDetail from './pages/SoftwareDetail';
import Upload from './pages/Upload';
import { ForgotPassword, Login, ResetPassword, Signup, UserProfile } from './pages/Account';
import { DiscussionPage, GroupPage, GroupsList, Invites, NewGroup } from './pages/Groups';
import Admin from './pages/Admin';
import { About, Contact, NotFound, Privacy, ReportInfo, Rules } from './pages/Info';
import './styles.css';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout><Home /></Layout>} />
      <Route path="/categories" element={<Layout><Categories /></Layout>} />
      <Route path="/category/:slug" element={<Layout><CategoryPage /></Layout>} />
      <Route path="/search" element={<Layout><Search /></Layout>} />
      <Route path="/software/:id" element={<Layout><SoftwareDetail /></Layout>} />
      <Route path="/upload" element={<Layout sidebar={false}><Upload /></Layout>} />
      <Route path="/login" element={<Layout><Login /></Layout>} />
      <Route path="/signup" element={<Layout><Signup /></Layout>} />
      <Route path="/forgot" element={<Layout><ForgotPassword /></Layout>} />
      <Route path="/reset-password" element={<Layout><ResetPassword /></Layout>} />
      <Route path="/user/:username" element={<Layout><UserProfile /></Layout>} />
      <Route path="/groups" element={<Layout><GroupsList /></Layout>} />
      <Route path="/groups/new" element={<Layout><NewGroup /></Layout>} />
      <Route path="/groups/:slug" element={<Layout><GroupPage /></Layout>} />
      <Route path="/groups/:slug/d/:id" element={<Layout><DiscussionPage /></Layout>} />
      <Route path="/invites" element={<Layout><Invites /></Layout>} />
      <Route path="/admin" element={<Layout sidebar={false}><Admin /></Layout>} />
      <Route path="/about" element={<Layout><About /></Layout>} />
      <Route path="/rules" element={<Layout><Rules /></Layout>} />
      <Route path="/report" element={<Layout><ReportInfo /></Layout>} />
      <Route path="/contact" element={<Layout><Contact /></Layout>} />
      <Route path="/privacy" element={<Layout><Privacy /></Layout>} />
      <Route path="*" element={<Layout><NotFound /></Layout>} />
    </Routes>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ScrollToTop />
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
