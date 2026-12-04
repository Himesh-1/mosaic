"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  UserProfile,
  DeviceSessionInfo,
  LoginRequest,
  RegisterRequest,
  GuestJoinRequest,
  UpdateProfileRequest,
} from "@mosaic/contracts";
import { api, ApiError } from "../lib/api";

import { getOrCreateDeviceId } from "../lib/offline/outbox";
import { outboxRepo } from "../lib/offline/repositories/outbox-repo";

interface AuthContextType {
  user: UserProfile | null;
  session: DeviceSessionInfo | null;
  isLoading: boolean;
  login: (payload: LoginRequest) => Promise<void>;
  register: (payload: RegisterRequest) => Promise<void>;
  guestLogin: (payload: GuestJoinRequest) => Promise<void>;
  updateProfile: (payload: UpdateProfileRequest) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<DeviceSessionInfo | null>(() => {
    if (typeof window !== "undefined") {
      const savedToken = localStorage.getItem("mosaic_session_token");
      if (savedToken) {
        return {
          id: "",
          token: savedToken,
          last_seen_at: "",
          expires_at: "",
        };
      }
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(true);

  const saveToken = (s?: DeviceSessionInfo | null) => {
    if (typeof window !== "undefined") {
      if (s?.token) {
        localStorage.setItem("mosaic_session_token", s.token);
      } else if (s?.id) {
        localStorage.setItem("mosaic_session_token", s.id);
      }
    }
  };

  const removeToken = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("mosaic_session_token");
    }
  };

  const syncDeviceRegistration = () => {
    if (typeof window !== "undefined") {
      const deviceId = getOrCreateDeviceId();
      api.registerDevice({ device_id: deviceId }).catch(() => {});
    }
  };

  const fetchCurrentUser = useCallback(async () => {
    try {
      const data = await api.getMe();
      setUser(data.user);
      setSession(data.session);
      saveToken(data.session);
      syncDeviceRegistration();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setUser(null);
        setSession(null);
        removeToken();
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  const login = async (payload: LoginRequest) => {
    const deviceId = getOrCreateDeviceId();
    const data = await api.login({
      ...payload,
      device_id: payload.device_id || deviceId,
    });
    setUser(data.user);
    setSession(data.session);
    saveToken(data.session);
    syncDeviceRegistration();
  };

  const register = async (payload: RegisterRequest) => {
    const deviceId = getOrCreateDeviceId();
    const data = await api.register({
      ...payload,
      device_id: payload.device_id || deviceId,
    });
    setUser(data.user);
    setSession(data.session);
    saveToken(data.session);
    syncDeviceRegistration();
  };

  const guestLogin = async (payload: GuestJoinRequest) => {
    const deviceId = getOrCreateDeviceId();
    const data = await api.guestLogin({
      ...payload,
      device_id: payload.device_id || deviceId,
    });
    setUser(data.user);
    setSession(data.session);
    saveToken(data.session);
    syncDeviceRegistration();
  };

  const updateProfile = async (payload: UpdateProfileRequest) => {
    const updated = await api.updateProfile(payload);
    setUser(updated);
    return updated;
  };

  const logout = async () => {
    try {
      const pending = await outboxRepo.getAllPending();
      if (pending && pending.length > 0) {
        console.warn(
          `Logging out while ${pending.length} operations remain unsynced in local outbox.`,
        );
      }
    } catch {}
    await api.logout();
    setUser(null);
    setSession(null);
    removeToken();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        login,
        register,
        guestLogin,
        updateProfile,
        logout,
        refresh: fetchCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
