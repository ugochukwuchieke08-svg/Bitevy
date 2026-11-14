"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";

type AdminStatus = {
  loading: boolean;
  allowed: boolean;
  userId: string | null;
};

export function useAdmin(): AdminStatus {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const checkAdminAccess = useCallback(async () => {
    setLoading(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setAllowed(false);
        setUserId(null);
        router.replace("/");
        return;
      }

      setUserId(user.id);

      const { data, error } = await supabase
        .from("admins")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Failed to check admin access:", error);
        setAllowed(false);
        return;
      }

      setAllowed(!!data);
    } catch (error) {
      console.error("Admin access check failed:", error);
      setAllowed(false);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    checkAdminAccess();
  }, [checkAdminAccess]);

  return {
    loading,
    allowed,
    userId,
  };
}