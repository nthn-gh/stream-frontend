import { createRouter, createWebHashHistory, START_LOCATION } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/dashboard',
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { requiresAuth: false },
    },
    {
      // Therapist accounts are created by an administrator (invite-only). Old links land on sign-in.
      path: '/register',
      redirect: '/login',
    },
    {
      path: '/account-status',
      name: 'account-status',
      component: () => import('@/views/AccountStatusView.vue'),
      meta: { requiresAuth: true, allowRestricted: true },
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: () => import('@/views/DashboardView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/patients',
      name: 'patients',
      component: () => import('@/views/PatientsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/patients/:id',
      name: 'patient-profile',
      component: () => import('@/views/PatientProfileView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/assign-exercise',
      name: 'assign-exercise',
      component: () => import('@/views/AssignExerciseView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/alerts',
      name: 'alerts',
      component: () => import('@/views/AlertsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/messages',
      name: 'messages',
      component: () => import('@/views/MessagesView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/reports',
      name: 'reports',
      component: () => import('@/views/ReportsView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('@/views/SettingsView.vue'),
      meta: { requiresAuth: true, allowRestricted: true, allowAdmin: true },
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/AdminView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true },
    },
  ],
})

// Route meta used below:
//   requiresAdmin    only role 'admin' may enter
//   allowAdmin       a therapist page an admin may also open (everything else sends admins to /admin,
//                    because the therapist pages are empty for an account with no therapist profile)
//   allowRestricted  open to a therapist who is pending, rejected or deactivated
// This is navigation, not security: the database checks every read and write again.
// Redirects during first navigation share a single session restoration.
let restoration: Promise<boolean> | undefined
router.beforeEach(async (to, from) => {
  const authStore = useAuthStore()

  const initial = from === START_LOCATION
  if (initial) {
    restoration ??= authStore.checkAuth()
    await restoration
  }

  const requiresAuth = to.meta.requiresAuth !== false
  const requiresAdmin = to.meta.requiresAdmin === true

  if (requiresAuth) {
    const isAuth = authStore.isAuthenticated || (!initial && await authStore.checkAuth())

    if (!isAuth) {
      return '/login'
    }

    if (!authStore.isTherapist && !authStore.isAdmin) {
      console.error('Access denied - not a therapist or admin')
      await authStore.logout()
      return '/login'
    }

    if (authStore.isAdmin) {
      if (!requiresAdmin && to.meta.allowAdmin !== true) {
        return '/admin'
      }
    } else {
      if (requiresAdmin) {
        return '/dashboard'
      }

      const restricted = authStore.therapistAccess !== 'active'
      if (restricted && to.meta.allowRestricted !== true) {
        return '/account-status'
      }
      if (!restricted && to.name === 'account-status') {
        return '/dashboard'
      }
    }
  }

  if (to.path === '/login' && authStore.isAuthenticated) {
    return authStore.homeRoute
  }

  return true
})

export default router
