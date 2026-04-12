"use client";

import { useEffect, useState } from "react";
import { Button, InlineLoading } from "@carbon/react";

import { finishLocalLogin, startLocalLogin } from "../../../lib/auth";

export default function AuthCallbackPage() {
  const [error, setError] = useState("");
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        await finishLocalLogin(window.location.search);
        if (!cancelled) {
          window.location.replace("/");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Authentication failed.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!error) {
    return (
      <main style={{ padding: "2rem" }}>
        <InlineLoading description="Finishing sign-in..." />
      </main>
    );
  }

  return (
    <main style={{ padding: "2rem", display: "grid", gap: "1rem" }}>
      <div>{error}</div>
      <div style={{ display: "flex", gap: "0.75rem" }}>
        <Button
          kind="primary"
          disabled={retrying}
          onClick={async () => {
            setRetrying(true);
            try {
              await startLocalLogin();
            } catch (err) {
              setError(err.message || "Authentication failed.");
              setRetrying(false);
            }
          }}
        >
          Sign in again
        </Button>
        <Button kind="secondary" onClick={() => window.location.replace("/")}>
          Back
        </Button>
      </div>
    </main>
  );
}
