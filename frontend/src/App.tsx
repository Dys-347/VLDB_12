import { Routes, Route, Navigate, useLocation } from 'react-router'
import { useAuthSession } from './components/AuthSessionContext'
import { LoginScreen } from './components/LoginScreen'
import { VirtualCockpit } from './pages/VirtualCockpit'
import VideoMonitor from './pages/VideoMonitor'
import Monitor from './pages/Monitor'
import { WaylinePlanner } from './pages/WaylinePlanner'
import Device from './pages/Device'
import Logs from './pages/Logs'
import { MediaLibrary } from './pages/MediaLibrary'
import { ThreeMetering } from './pages/ThreeMetering'
import { SituationAwareness } from './pages/SituationAwareness'
import { LegacyMapWorkspace } from './pages/LegacyMapWorkspace'
import { PermissionAdmin } from './pages/PermissionAdmin'
import { FlightPlans } from './pages/FlightPlans'
import { FlightPlanCreate } from './pages/FlightPlanCreate'
import { ErrorBoundary } from './components/ErrorBoundary'
import { canAccessRoute, getDefaultRouteForPermission } from './core/permission'

function MediaLibraryWithAuth() {
  const { permission } = useAuthSession()
  return <MediaLibrary permission={permission} />
}

function PlanManagement() {
  return <FlightPlans />
}

function ReportCenter() {
  return <Logs initialTab="reports" visibleTabs={['reports']} />
}

function RequireAuth({ children, featurePath }: { children: React.ReactNode; featurePath: string }) {
  const location = useLocation()
  const { isAuthenticated, isLoading, permission } = useAuthSession()
  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#080A0E] text-white">
        <div className="animate-spin h-8 w-8 border-2 border-[#00C9A7] border-t-transparent rounded-full" />
      </div>
    )
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (!canAccessRoute(featurePath, permission)) {
    return <Navigate to={getDefaultRouteForPermission(permission)} replace />
  }

  return <>{children}</>
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginScreen />} />
      <Route path="/" element={<RequireAuth featurePath="/"><ErrorBoundary><SituationAwareness /></ErrorBoundary></RequireAuth>} />
      <Route path="/project" element={<RequireAuth featurePath="/project"><ErrorBoundary><LegacyMapWorkspace /></ErrorBoundary></RequireAuth>} />
      <Route path="/mission" element={<RequireAuth featurePath="/mission"><ErrorBoundary><WaylinePlanner /></ErrorBoundary></RequireAuth>} />
      <Route path="/plans" element={<RequireAuth featurePath="/plans"><PlanManagement /></RequireAuth>} />
      <Route path="/plans/new" element={<RequireAuth featurePath="/plans"><ErrorBoundary><FlightPlanCreate /></ErrorBoundary></RequireAuth>} />
      <Route path="/monitor" element={<RequireAuth featurePath="/monitor"><Monitor /></RequireAuth>} />
      <Route path="/flight" element={<RequireAuth featurePath="/flight"><VirtualCockpit /></RequireAuth>} />
      <Route path="/video" element={<RequireAuth featurePath="/video"><VideoMonitor /></RequireAuth>} />
      <Route path="/media" element={<RequireAuth featurePath="/media"><ErrorBoundary><MediaLibraryWithAuth /></ErrorBoundary></RequireAuth>} />
      <Route path="/reports" element={<RequireAuth featurePath="/reports"><ReportCenter /></RequireAuth>} />
      <Route path="/metering" element={<RequireAuth featurePath="/metering"><ErrorBoundary><ThreeMetering /></ErrorBoundary></RequireAuth>} />
      <Route path="/device" element={<RequireAuth featurePath="/device"><Device /></RequireAuth>} />
      <Route path="/logs" element={<RequireAuth featurePath="/logs"><Logs /></RequireAuth>} />
      <Route path="/situation" element={<Navigate to="/" replace />} />
      <Route path="/permission" element={<RequireAuth featurePath="/permission"><ErrorBoundary><PermissionAdmin /></ErrorBoundary></RequireAuth>} />
    </Routes>
  )
}







