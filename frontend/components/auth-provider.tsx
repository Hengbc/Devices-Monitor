"use client"

import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { getCurrentUser, login as loginRequest, type User } from "@/lib/api"

const STORAGE_KEY = "device-monitor-session"

interface StoredSession {
  accessToken: string
  expiresAt: string
  user: User
}

interface AuthContextValue {
  status: "loading" | "authenticated" | "unauthenticated"
  session: StoredSession | null
  user: User | null
  login: (username: string, password: string) => Promise<User>
  logout: () => void
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function getSessionStorage() {
  if (typeof window === "undefined") {
    return null
  }

  return window.sessionStorage
}

function persistSession(session: StoredSession | null) {
  const storage = getSessionStorage()
  if (!storage || typeof window === "undefined") {
    return
  }

  if (!session) {
    storage.removeItem(STORAGE_KEY)
    window.localStorage.removeItem(STORAGE_KEY)
    return
  }

  storage.setItem(STORAGE_KEY, JSON.stringify(session))
  window.localStorage.removeItem(STORAGE_KEY)
}

function parseStoredSession(value: string | null): StoredSession | null {
  if (!value) {
    return null
  }

  try {
    const parsed = JSON.parse(value) as StoredSession
    if (!parsed.accessToken || !parsed.user) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading")
  const [session, setSession] = useState<StoredSession | null>(null)
  const authRequestVersionRef = useRef(0)

  useEffect(() => {
    const storage = getSessionStorage()
    const storedSession = parseStoredSession(storage?.getItem(STORAGE_KEY) ?? null)
    const legacySession = storedSession
      ? null
      : parseStoredSession(window.localStorage.getItem(STORAGE_KEY))
    const restoredSession = storedSession ?? legacySession

    if (legacySession) {
      persistSession(legacySession)
    }

    if (!restoredSession) {
      setStatus("unauthenticated")
      return
    }

    const sessionToRestore: StoredSession = restoredSession

    let cancelled = false
    const restoreRequestVersion = ++authRequestVersionRef.current

    async function restoreSession() {
      try {
        const user = await getCurrentUser(sessionToRestore.accessToken)
        if (cancelled || restoreRequestVersion !== authRequestVersionRef.current) {
          return
        }

        const nextSession: StoredSession = { ...sessionToRestore, user }
        persistSession(nextSession)
        startTransition(() => {
          setSession(nextSession)
          setStatus("authenticated")
        })
      } catch {
        if (cancelled || restoreRequestVersion !== authRequestVersionRef.current) {
          return
        }
        persistSession(null)
        startTransition(() => {
          setSession(null)
          setStatus("unauthenticated")
        })
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  async function login(username: string, password: string) {
    const loginRequestVersion = ++authRequestVersionRef.current
    const response = await loginRequest(username, password)
    if (loginRequestVersion !== authRequestVersionRef.current) {
      return response.user
    }

    const nextSession: StoredSession = {
      accessToken: response.access_token,
      expiresAt: new Date(Date.now() + response.expires_in * 1000).toISOString(),
      user: response.user,
    }

    persistSession(nextSession)
    setSession(nextSession)
    setStatus("authenticated")
    return response.user
  }

  function logout() {
    authRequestVersionRef.current += 1
    persistSession(null)
    setSession(null)
    setStatus("unauthenticated")
  }

  async function refreshSession() {
    if (!session) {
      setStatus("unauthenticated")
      return
    }

    const refreshRequestVersion = ++authRequestVersionRef.current
    const user = await getCurrentUser(session.accessToken)
    if (refreshRequestVersion !== authRequestVersionRef.current) {
      return
    }

    const nextSession = { ...session, user }
    persistSession(nextSession)
    setSession(nextSession)
    setStatus("authenticated")
  }

  return (
    <AuthContext.Provider
      value={{
        status,
        session,
        user: session?.user ?? null,
        login,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.")
  }
  return context
}
