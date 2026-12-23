// src/App.tsx
import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import Pricing from './pages/Pricing'
import Services from './pages/Services'
import SamplesPage from './pages/SamplesPage'
import AuthPage from './pages/AuthPage'
import { Privacy, Refunds, Terms } from './pages/Legal'
import RequireAuth from './dashboard/RequireAuth'

// Dashboard and admin load on demand so the public pages stay light.
const Dashboard = lazy(() => import('./dashboard/Dashboard'))
const NewProject = lazy(() => import('./dashboard/NewProject'))
const ProjectPage = lazy(() => import('./dashboard/ProjectPage'))
const ResetPassword = lazy(() => import('./dashboard/ResetPassword'))
const CheckEmail = lazy(() => import('./pages/CheckEmail'))
const Admin = lazy(() => import('./pages/Admin'))

const lazyPage = (el: React.ReactNode) => <Suspense fallback={null}>{el}</Suspense>
const privatePage = (el: React.ReactNode) => <RequireAuth>{lazyPage(el)}</RequireAuth>

export default function App() {
  return <Routes>
    <Route path="admin" element={lazyPage(<Admin />)} />
    <Route element={<Layout />}>
      <Route index element={<Home />} />
      <Route path="pricing" element={<Pricing />} />
      <Route path="services" element={<Services />} />
      <Route path="samples" element={<SamplesPage />} />
      <Route path="work" element={<Navigate to="/samples" replace />} />
      <Route path="signin" element={<AuthPage mode="signin" />} />
      <Route path="signup" element={<AuthPage mode="signup" />} />
      <Route path="reset-password" element={lazyPage(<ResetPassword />)} />
      <Route path="check-email" element={lazyPage(<CheckEmail />)} />
      <Route path="dashboard" element={privatePage(<Dashboard />)} />
      <Route path="dashboard/new" element={privatePage(<NewProject />)} />
      <Route path="dashboard/projects/:id" element={privatePage(<ProjectPage />)} />
      <Route path="process" element={<Navigate to="/#how" replace />} />
      <Route path="contact" element={<Navigate to="/#faq" replace />} />
      <Route path="privacy" element={<Privacy />} />
      <Route path="refunds" element={<Refunds />} />
      <Route path="refund-policy" element={<Navigate to="/refunds" replace />} />
      <Route path="terms" element={<Terms />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
}
